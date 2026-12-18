# Is there a key, a link or somebody's number in the open? Looks through every version of every file on every branch, also what was deleted later:
#   python3 tools/leaks.py .      (numbers that begin with 0100000 or look made up belong to the tests; 01092444750 is the owner's own, public on purpose)
import subprocess,re,base64,json,sys
def run(*a,**k): return subprocess.run(a,capture_output=True,**k).stdout
PAT={'secret key':rb'sb_secret_[A-Za-z0-9_-]{8,}','private key':rb'-----BEGIN [A-Z ]*PRIVATE KEY-----','jwt':rb'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}','github token':rb'gh[pousr]_[A-Za-z0-9]{30,}','google key':rb'AIza[0-9A-Za-z_-]{30,}','aws':rb'AKIA[0-9A-Z]{16}','supabase token':rb'sbp_[a-f0-9]{30,}','database address':rb'postgres(?:ql)?://[^\s"\'`]+:[^\s"\'`@]+@','invite link':rb'#go-[0-9a-f]{32}','egyptian number':rb'(?<![\d.])(?:\+?20|0)1[0125]\d{8}(?!\d)'}
for repo in sys.argv[1:]:
    ids=set()
    for l in run('git','-C',repo,'rev-list','--all','--objects').decode('utf8','replace').splitlines():
        p=l.split(' ',1); ids.add((p[0],p[1] if len(p)>1 else ''))
    n=0; found={}
    for i,name in ids:
        if not name: continue
        t=run('git','-C',repo,'cat-file','-t',i).strip()
        if t!=b'blob': continue
        b=run('git','-C',repo,'cat-file','blob',i); n+=1
        for k,r in PAT.items():
            for m in set(re.findall(r,b)):
                v=m.decode('latin1')
                if k=='jwt':
                    try: v='role '+json.loads(base64.urlsafe_b64decode(v.split('.')[1]+'=='))['role']
                    except Exception: v='token'
                found.setdefault(k,{}).setdefault(v[:14]+('…' if len(v)>14 else ''),set()).add(name)
    print(repo.split('/')[-1],n,'files in all history'); 
    for k,d in found.items():
        for v,f in sorted(d.items())[:60]: print('  ',k,'|',v,'|',', '.join(sorted(f))[:150])
