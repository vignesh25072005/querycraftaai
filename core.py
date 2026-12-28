"""QueryCraft data engine. All query execution uses a read-only SQLite snapshot."""
import sqlite3 as sq, csv,io,json,random,datetime,os,re,time,statistics,math,base64,uuid,urllib.request,urllib.error
from pathlib import Path
from contextlib import closing
ROOT=Path(__file__).resolve().parent
DATA=ROOT/'data'
DATA.mkdir(exist_ok=True)
def quote(s):return '"'+s.replace('"','""')+'"'
def cfg(key,default=''):
    path=ROOT/'.env'
    if path.exists():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            k,_,v=line.partition('=')
            if k.strip()==key:return v.strip().strip('"').strip("'") or default
    return os.getenv(key) or default

def sample():
    path=DATA/'demo.db'
    if path.exists():return
    r=random.Random(17)
    with closing(sq.connect(DATA/'building.tmp')) as c:
        c.executescript('''
        DROP TABLE IF EXISTS orders;DROP TABLE IF EXISTS products;DROP TABLE IF EXISTS customers;
        CREATE TABLE customers(customer_id INTEGER PRIMARY KEY,customer_name TEXT,city TEXT);
        CREATE TABLE products(product_id INTEGER PRIMARY KEY,product TEXT,category TEXT,price INTEGER);
        CREATE TABLE orders(order_id INTEGER PRIMARY KEY,order_date TEXT,customer_id INTEGER REFERENCES customers,product_id INTEGER REFERENCES products,quantity INTEGER,revenue INTEGER,profit INTEGER,channel TEXT);
        ''')
        c.executemany('insert into customers values(?,?,?)',[(i,f'Customer {i:04}',r.choice(['Hyderabad','Delhi','Mumbai','Chennai','Bengaluru','Pune'])) for i in range(1,1001)])
        products=[('Laptop','Computers',52000),('Monitor','Computers',14000),('Headphones','Audio',3300),('Earbuds','Audio',1800),('Phone','Mobile',23500),('Tablet','Mobile',17500),('Keyboard','Accessories',1500),('Mouse','Accessories',650),('Charger','Accessories',950),('Speaker','Audio',4100)]
        c.executemany('insert into products values(?,?,?,?)',[(i+1,*p) for i,p in enumerate(products)])
        rows=[]
        for i in range(12000):
            date=datetime.date(2025,1,1)+datetime.timedelta(days=int(365*r.random()**.82))
            k=r.randrange(10);qty=r.choice([1,1,1,2,3,4])
            rev=round(products[k][2]*qty*r.choice([.85,.95,1]))
            rows.append((i+1,date.isoformat(),r.randint(1,1000),k+1,qty,rev,round(rev*r.uniform(.06,.32)),r.choice(['Web','Store','App'])))
        c.executemany('insert into orders values(?,?,?,?,?,?,?,?)',rows);c.commit()
    (DATA/'building.tmp').replace(path)

def path_for(uid):
    if not re.fullmatch('demo|[a-f0-9]{16}',uid):raise ValueError('Unknown dataset')
    return DATA/(uid+'.db')

def snapshot(name,raw):
    uid=uuid.uuid4().hex[:16];p=path_for(uid)
    try:
        if name.lower().endswith(('.db','.sqlite','.sqlite3')):
            if not raw.startswith(b'SQLite format 3\x00'):raise ValueError('Choose an unencrypted SQLite database.')
            p.write_bytes(raw)
        else:
            text=raw.decode('utf-8-sig')
            try:dialect=csv.Sniffer().sniff(text[:4096],delimiters=',;\t|')
            except csv.Error:dialect=csv.excel
            reader=csv.reader(io.StringIO(text),dialect)
            cols=[s.strip() for s in next(reader,[])]
            if not cols or len(cols)>100 or len(set(x.lower() for x in cols))!=len(cols) or not all(cols):raise ValueError('Use 1–100 unique, nonempty column headings.')
            rows=[]
            for n,row in enumerate(reader,2):
                if not row:continue
                if len(row)!=len(cols):raise ValueError(f'Check column count at record {n}')
                rows.append([v.strip() or None for v in row])
                if len(rows)>100000:raise ValueError('Maximum 100,000 records.')
            if not rows:raise ValueError('No data rows found.')
            def dtype(vs):
                values=[v for v in vs if v is not None]
                if values and all(re.fullmatch(r'[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?',v) and len(v)<16 and math.isfinite(float(v)) for v in values):return 'NUMERIC'
                return 'TEXT'
            defs=','.join(quote(k)+' '+dtype(vs) for k,vs in zip(cols,zip(*rows)))
            with closing(sq.connect(p)) as c:
                c.execute('CREATE TABLE dataset ('+defs+')')
                c.executemany('INSERT INTO dataset VALUES ('+','.join('?'*len(cols))+')',rows);c.commit()
        schema(uid)
        p.with_suffix('.txt').write_text(Path(name).name,encoding='utf8')
        return uid
    except Exception:
        p.unlink(missing_ok=True);raise

def connect(uid):
    c=sq.connect(path_for(uid).as_uri()+'?mode=ro&immutable=1',uri=True)
    c.execute('PRAGMA trusted_schema=OFF');c.execute('PRAGMA query_only=ON')
    c.setlimit(sq.SQLITE_LIMIT_LENGTH,2000000);c.setlimit(sq.SQLITE_LIMIT_SQL_LENGTH,30000)
    deadline=time.monotonic()+5
    c.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
    return c

def schema(uid):
    with closing(connect(uid)) as c:
        names=[r[0] for r in c.execute("select name from sqlite_schema where type='table' and name not like 'sqlite_%' and upper(sql) not like 'CREATE VIRTUAL%' limit 31")]
        if not names or len(names)>30:raise ValueError('Use a database with 1–30 ordinary tables.')
        result={}
        for name in names:
            cols={r[1]:r[2] or 'ANY' for r in c.execute('pragma table_info('+quote(name)+')')}
            if len(cols)>100:raise ValueError('Maximum 100 columns per table.')
            result[name]=dict(cols=cols,count=c.execute('select count(*) from '+quote(name)).fetchone()[0])
        return result

SAFE=set('sum avg count min max total abs round coalesce ifnull nullif cast lower upper trim ltrim rtrim replace substr substring length instr like glob date time datetime strftime julianday unixepoch group_concat typeof iif row_number rank dense_rank lag lead first_value last_value ntile sqrt pow floor ceil'.split())
def query(uid,sql,limit=500):
    if not re.match(r'^\s*(select|with)\b',sql,re.I):raise ValueError('Only SELECT statements and read-only CTEs are supported.')
    names=set(schema(uid))
    def allow(op,a,b,db,source):
        ok=op in (sq.SQLITE_SELECT,sq.SQLITE_RECURSIVE) or (op==sq.SQLITE_READ and a in names) or (op==sq.SQLITE_FUNCTION and str(b).lower() in SAFE)
        return sq.SQLITE_OK if ok else sq.SQLITE_DENY
    with closing(connect(uid)) as c:
        c.set_authorizer(allow)
        cur=c.execute(sql)
        cols=[v[0] for v in cur.description]
        rows=[];size=0
        for row in cur:
            if len(rows)>=limit or size>4000000:return dict(cols=cols,rows=rows,more=True)
            row=[('[binary]' if isinstance(x,bytes) else str(x) if isinstance(x,float) and not math.isfinite(x) else x) for x in row]
            size+=sum(len(str(x)) for x in row)
            rows.append(row)
        return dict(cols=cols,rows=rows,more=False)

def profile(uid,table):
    meta=schema(uid)[table]
    res=query(uid,'SELECT * FROM '+quote(table),5000)
    rows=res['rows'];n=len(rows);stats=[]
    for j,k in enumerate(res['cols']):
        values=[r[j] for r in rows if r[j]!=None]
        num=bool(values) and all(isinstance(v,(float,int)) for v in values)
        s=dict(name=k,type='Number' if num else meta['cols'][k],missing=n-len(values),unique=len(set(values)))
        if num:
            a,b,c=statistics.quantiles(values,n=4,method='inclusive') if len(values)>1 else [values[0]]*3
            s.update(mean=round(statistics.mean(values),3),median=b,min=min(values),max=max(values),outliers=sum(v<a-1.5*(c-a) or v>c+1.5*(c-a) for v in values))
        stats.append(s)
    pairs=[]
    nums=[j for j,s in enumerate(stats) if 'mean' in s][:12]
    for i in nums:
        for j in nums:
            if j<=i:continue
            data=[(r[i],r[j]) for r in rows if None not in (r[i],r[j])]
            if len(data)>2:
                try:pairs.append([stats[i]['name'],stats[j]['name'],round(statistics.correlation(*zip(*data)),3)])
                except statistics.StatisticsError:pass
    return dict(n=n,stats=stats,duplicates=n-len(set(map(tuple,rows))),pairs=sorted(pairs,key=lambda x:-abs(x[2]))[:6],preview=rows[:10])

def local(uid,q,table):
    q=q.lower()
    if uid=='demo':
        agg='SUM(revenue)' if 'profit' not in q else 'SUM(profit)'
        label='Revenue' if 'profit' not in q else 'Profit'
        if 'unit' in q or 'quantity' in q or 'selling' in q:agg,label='SUM(quantity)','Units'
        if 'order count' in q or 'number of orders' in q:agg,label='COUNT(*)','Orders'
        group=next(((pattern,col) for pattern,col in [('month',"strftime('%Y-%m',order_date)"),('categor','category'),('product','product'),('cit','city'),('channel','channel'),('customer','customer_name')] if pattern in q),None)
        if any(w in q for w in ('sales','revenue','profit','order count','number of orders','unit','selling','quantity')):
            city=next((v for v in ['Hyderabad','Delhi','Mumbai','Chennai','Bengaluru','Pune'] if v.lower() in q),None)
            select=(group[1]+(' AS Month' if group[0]=='month' else '')+', ') if group else ''
            sql=f'SELECT {select}{agg} AS {label}\nFROM orders JOIN customers USING(customer_id) JOIN products USING(product_id)'
            if city:sql+="\nWHERE city = '"+city+"'"
            if group:sql+='\nGROUP BY 1 ORDER BY '+('1' if group[0]=='month' else '2 DESC')
            n=re.search(r'top (\d+)',q)
            if n:sql+=' LIMIT '+n[1]
            return sql
    cols=schema(uid)[table]['cols']
    if 'preview' in q:return 'SELECT * FROM '+quote(table)+' LIMIT 20'
    if 'count rows' in q:return 'SELECT COUNT(*) AS rows FROM '+quote(table)
    for k in sorted(cols,key=len,reverse=True):
        if k.lower() in q:
            for word,fn in [('average','AVG'),('sum','SUM'),('minimum','MIN'),('maximum','MAX')]:
                if word in q:return f'SELECT {fn}({quote(k)}) AS result FROM '+quote(table)
    raise ValueError('Use a sample question, enter SQL or enable Gemini / Ollama for free-form questions.')
