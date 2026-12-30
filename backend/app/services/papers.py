"""抽题、快照判分、正式流水和幂等回执原子提交。"""
from app.core.errors import AppError
from app.db.database import Database
from app.repositories.common import Receipt, dump, identifier, now, parse, require_concept, require_profile
from app.repositories.questions import seen_question_ids, snapshot
from app.schemas.business import (AnswerInput, AnswerResponse, PaperDocument, PaperInput, PaperResponse,
                                  PublicQuestion, SavedAnswer)
from app.services.diagnosis import next_action


class PaperService:
    def __init__(self, database: Database):
        self.database = database

    def create(self, value: PaperInput, key: str) -> PaperResponse:
        with self.database.transaction(write=True) as db:
            receipt = Receipt(db, key, 'POST', '/papers', value.model_dump())
            cached = receipt.replay()
            if cached is not None:
                return PaperResponse.model_validate(cached)
            require_profile(db)
            require_concept(db, value.concept)
            scope = {value.concept}
            if value.kind == 'initial':
                # 仅正式发布的edge参与范围；4.2不将候选CSV自动发布。
                pending = [value.concept]
                while pending:
                    for row in db.execute("SELECT src FROM edge WHERE dst=? AND kind='requires_before'", (pending.pop(),)):
                        if row['src'] not in scope:
                            scope.add(row['src'])
                            pending.append(row['src'])
            rows = db.execute('SELECT * FROM question ORDER BY id').fetchall()
            rows = [r for r in rows if r['main'] in scope and (value.kind == 'practice' or r['verified'])]
            seen = seen_question_ids(db)
            if value.kind in ('confirm', 'retest'):
                rows = [r for r in rows if r['id'] not in seen]
            if value.kind == 'confirm':
                recent = db.execute('SELECT a.correct FROM attempt a JOIN question q ON q.id=a.qid '
                                    'WHERE q.main=? AND a.correct IS NOT NULL ORDER BY a.id DESC LIMIT 2', (value.concept,)).fetchall()
                if len(recent) < 2 or any(r['correct'] != 0 for r in recent):
                    raise AppError(409, 'CONFIRM_NOT_TRIGGERED', '尚未出现同一主考点连续两次有效错误。')
                # 重复点击即使换请求键，也返回尚未提交的同考点确认卷。
                for paper in db.execute("SELECT id,items FROM paper WHERE kind='confirm' ORDER BY created DESC,id"):
                    document = parse(PaperDocument, paper['items'])
                    if document.concept == value.concept and not document.responses:
                        response = self._public(paper['id'], document)
                        receipt.save(response)
                        return response
            target = 15 if value.kind == 'initial' else 1
            # 优先未测主考点，再未见题；同主考点轮换抽取而不是填充一个点。
            answered = {r['id']: r['answered'] for r in db.execute('SELECT * FROM mastery')}
            groups = {}
            for row in sorted(rows, key=lambda r: (r['id'] in seen, r['id'])):
                groups.setdefault(row['main'], []).append(row)
            selected = []
            while len(selected) < target and groups:
                for main in sorted(list(groups), key=lambda k: (answered.get(k, 0) > 0, k)):
                    selected.append(groups[main].pop(0))
                    if not groups[main]:
                        del groups[main]
                    if len(selected) == target:
                        break
            if len(selected) < target:
                raise AppError(409, 'QUESTION_BANK_INSUFFICIENT',
                               f'当前范围有{len(selected)}道可用题，需{target}道；请补充核验题或选择普通练习。')
            document = PaperDocument(concept=value.concept, items=[snapshot(r) for r in selected])
            paper_id = identifier('paper')
            db.execute('INSERT INTO paper(id,kind,items,created) VALUES(?,?,?,?)',
                       (paper_id, value.kind, dump(document), now()))
            response = self._public(paper_id, document)
            receipt.save(response)
            return response

    @staticmethod
    def _public(paper_id: str, document: PaperDocument) -> PaperResponse:
        return PaperResponse(id=paper_id, items=[PublicQuestion(id=q.id, prompt=q.payload.prompt,
            options=[f'{k}. {v}' for k, v in sorted(q.payload.options.items())], verified=q.verified) for q in document.items])

    def answer(self, paper_id: str, value: AnswerInput, key: str) -> AnswerResponse:
        with self.database.transaction(write=True) as db:
            receipt = Receipt(db, key, 'POST', f'/papers/{paper_id}/answers', value.model_dump())
            cached = receipt.replay()
            if cached is not None:
                return AnswerResponse.model_validate(cached)
            require_profile(db)
            row = db.execute('SELECT * FROM paper WHERE id=?', (paper_id,)).fetchone()
            if row is None:
                raise AppError(404, 'PAPER_NOT_FOUND', '试卷不存在。')
            document = parse(PaperDocument, row['items'])
            question = next((q for q in document.items if q.id == value.qid), None)
            if question is None:
                raise AppError(422, 'QUESTION_NOT_IN_PAPER', '题目不属于这份试卷。')
            if value.qid in document.responses:
                saved = document.responses[value.qid]
                if saved.choice != value.choice:
                    raise AppError(409, 'ANSWER_IMMUTABLE', '本题已提交或跳过，重练请使用新试卷。')
                receipt.save(saved.result)
                return saved.result
            if value.choice is not None and value.choice not in question.payload.options:
                raise AppError(422, 'INVALID_CHOICE', '所选选项不存在。')
            prior = db.execute('SELECT a.correct,a.cause FROM attempt a JOIN question q ON q.id=a.qid '
                               'WHERE q.main=? AND a.correct IS NOT NULL ORDER BY a.id DESC LIMIT 2', (question.main,)).fetchall()
            correct = None if value.choice is None else value.choice == question.payload.answer
            cause = question.payload.causes.get(value.choice, '').strip() if correct is False else ''
            counted = question.verified and correct is not None
            if question.verified:
                # 主考点/资格不允许被后台原地修改，避免快照判分与mastery统计漂移。
                current = db.execute('SELECT main,verified FROM question WHERE id=?', (question.id,)).fetchone()
                if current is None or current['main'] != question.main or current['verified'] != 1:
                    raise AppError(409, 'QUESTION_VERSION_CONFLICT', '题目版本或核验状态已改变，请重新取卷。')
                db.execute('INSERT INTO attempt(paper_id,qid,choice,correct,cause,submitted) VALUES(?,?,?,?,?,?)',
                           (paper_id, question.id, value.choice, int(correct) if correct is not None else None, cause or None, now()))
                # 跳过不计分，但正式答卷状态已变化，同样使旧候选快照过期。
                db.execute('UPDATE profile SET rev=rev+1 WHERE id=1')
            response = AnswerResponse(correct=correct, counted=counted, key=question.payload.answer,
                explanation=question.payload.explanation, concept=question.main,
                next=next_action(db, row['kind'], question.main, correct, cause, prior, verified=question.verified))
            document.responses[value.qid] = SavedAnswer(choice=value.choice, result=response)
            db.execute('UPDATE paper SET items=? WHERE id=?', (dump(document), paper_id))
            receipt.save(response)
            return response
