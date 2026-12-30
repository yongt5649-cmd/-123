from app.core.errors import AppError
from app.db.database import Database
from app.repositories.common import require_concept
from app.schemas.business import HomeResponse, ProfileInput, Revision, Statistic


class ProfileService:
    def __init__(self, database: Database):
        self.database = database

    def save(self, value: ProfileInput) -> Revision:
        with self.database.transaction(write=True) as db:
            require_concept(db, value.goal)
            previous = db.execute('SELECT * FROM profile WHERE id=1').fetchone()
            if previous is None:
                db.execute('INSERT INTO profile(id,goal,days,minutes,rev) VALUES(1,?,?,?,1)',
                           (value.goal, value.days, value.minutes))
                return Revision(rev=1)
            if (previous['goal'], previous['days'], previous['minutes']) == (value.goal, value.days, value.minutes):
                return Revision(rev=previous['rev'])
            db.execute('UPDATE profile SET goal=?,days=?,minutes=?,rev=rev+1 WHERE id=1',
                       (value.goal, value.days, value.minutes))
            return Revision(rev=previous['rev'] + 1)

    def home(self) -> HomeResponse:
        with self.database.transaction() as db:
            row = db.execute('SELECT * FROM profile WHERE id=1').fetchone()
            active = db.execute("SELECT id FROM plan WHERE status='active'").fetchone()
            stats = []
            for item in db.execute('SELECT * FROM mastery ORDER BY id'):
                # 跳过不覆盖最近一次有效答题的错因/时间。
                recent = db.execute('SELECT a.cause,a.submitted FROM attempt a JOIN question q ON q.id=a.qid '
                                    'WHERE q.main=? AND a.correct IS NOT NULL ORDER BY a.id DESC LIMIT 1', (item['id'],)).fetchone()
                stats.append(Statistic(concept=item['id'], answered=item['answered'], hits=item['hits'],
                                       last_cause=(recent['cause'] or '') if recent else '',
                                       last_seen=recent['submitted'] if recent else ''))
            return HomeResponse(profile=ProfileInput(goal=row['goal'], days=row['days'], minutes=row['minutes']) if row else None,
                                active_id=active['id'] if active else '',
                                completed=[r['task_id'] for r in db.execute('SELECT task_id FROM progress ORDER BY task_id')],
                                stats=stats)
