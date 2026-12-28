import unittest,tempfile,threading,urllib.request,json,base64,sqlite3,io
from pathlib import Path
from unittest.mock import patch
import core,server

class Studio(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        cls.old=core.DATA
        server.DATA=core.DATA=Path(cls.tmp.name)
        core.sample()
        cls.http=server.ThreadingHTTPServer(('127.0.0.1',0),server.App)
        threading.Thread(target=cls.http.serve_forever,daemon=True).start()
    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown();cls.http.server_close()
        core.DATA=server.DATA=cls.old;cls.tmp.cleanup()
    def send(self,action,**data):
        url='http://127.0.0.1:%d/'%self.http.server_port+action
        req=urllib.request.Request(url,json.dumps(data).encode(),{'Content-Type':'application/json','Origin':'http://127.0.0.1:8787'})
        with urllib.request.urlopen(req) as r:return json.load(r)
    def test_demo(self):
        self.assertEqual(self.send('init')['schema']['orders']['count'],12000)
        for q,n in [('Revenue by city',6),('Monthly revenue',12),('Top 5 products by profit',5),('Units by category',4),('Sales by channel',3)]:
            self.assertEqual(len(self.send('ask',id='demo',provider='Local rules',q=q,table='orders')['rows']),n)
    def test_csv(self):
        raw=b'city,amount,qty\nA,5,1\nA,5,1\nB,,2\nB,10,3'
        uid=self.send('upload',name='sales.csv',data=base64.b64encode(raw).decode())['id']
        p=self.send('profile',id=uid,table='dataset')
        self.assertEqual((p['duplicates'],p['stats'][1]['missing']),(1,1))
        self.assertEqual(self.send('query',id=uid,sql='select city,sum(amount) from dataset group by city order by city')['rows'],[['A',10],['B',10]])
    def test_sqlite(self):
        uid=core.snapshot('data.sqlite',core.path_for('demo').read_bytes())
        self.assertTrue(core.query(uid,'select * from orders')['more'])
    def test_readonly(self):
        for s in ['delete from orders','pragma table_info(orders)','with x as (select 1) delete from orders','select 1;select 2']:
            with self.assertRaises((ValueError,sqlite3.Error)):core.query('demo',s)
    @patch('server.llm',side_effect=['SELECT missing FROM orders','SELECT COUNT(*) FROM orders'])
    def test_correction(self,m):
        d=server.ask(dict(id='demo',table='orders',provider='Ollama',q='How many sales?'))
        self.assertEqual(d['rows'],[[12000]])
    def test_adapters(self):
        for mode,payload in [('Ollama',{'response':'SELECT 1'}),('Gemini',{'candidates':[{'content':{'parts':[{'text':'SELECT 1'}]}}]})]:
            with patch('server.cfg',return_value='example'),patch('urllib.request.urlopen',return_value=io.BytesIO(json.dumps(payload).encode())):
                self.assertEqual(server.llm(mode,'example'),'SELECT 1')
if __name__=='__main__':unittest.main()
