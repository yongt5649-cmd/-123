import csv,sqlite3,json,graphlib,pathlib
root=pathlib.Path(__file__).resolve().parent
db=sqlite3.connect(':memory:')
db.executescript((root/'schema.sql').read_text())
def read(f):
 with open(root/f,encoding='utf-8-sig') as fp:return list(csv.reader(fp))[1:]
nodes=read('concepts.csv');edges=read('edges.csv')
db.executemany('insert into concept values(?,?,?)',nodes)
db.executemany('insert into edge values(?,?,?)',edges)
g=graphlib.TopologicalSorter()
for a,b,k in edges:
 if k=='requires_before':g.add(b,a)
list(g.static_order())
def reject(sql):
 try:db.execute(sql)
 except sqlite3.IntegrityError:return
 raise AssertionError(sql)
reject("insert into profile values(1,'K30',1,0,1)")
db.execute("insert into question values('q','K06','{}',1),('u','K06','{}',0)")
db.execute("insert into paper values('p','practice','[]','now')")
sql="insert into attempt(paper_id,qid,choice,correct,submitted) values('p','q','A',0,'now')"
db.execute(sql);reject(sql);reject(sql.replace("'q'","'u'"))
assert db.execute("select answered,hits from mastery where id='K06'").fetchone()==(1,0)
for i in '12':db.execute("insert into run values(?,?,1,'ready','{}',0,'now',NULL)",(i,i))
db.execute("insert into plan values('a',NULL,'1','active','{}')")
reject("insert into plan values('b','a','2','active','{}')")
reject("update run set revision=2")
assert not db.execute('pragma foreign_key_check').fetchall()
api=json.loads((root/'openapi.json').read_text())
for path,verbs in api['paths'].items():
 for method,op in verbs.items():
  assert all('{'+p['name']+'}' in path for p in op['parameters'] if p['in']=='path')
  assert 'default' in op['responses']
print('OK',len(nodes),'concepts',len(edges),'edges',len(api['paths']),'paths')
