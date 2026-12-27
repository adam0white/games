"""Package the client and kit from a clean, lab-ci verified games worktree.

The tag lives in human-framework for the pinned tarball URLs. This utility only
builds archives and manifests. It makes no GitHub writes.
"""
from pathlib import Path, PurePosixPath
import argparse, hashlib, json, os, subprocess, tarfile

repo='adam0white/games'
parser=argparse.ArgumentParser()
parser.add_argument('ci_run',type=int)
parser.add_argument('out',type=Path)
args=parser.parse_args()
out=args.out.resolve()
def call(*cmd,cwd=None):
    return subprocess.check_output(cmd,cwd=cwd,text=True).strip()
def sha(blob):
    return hashlib.sha256(blob).hexdigest()
def put(dest,obj):
    dest.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n')
root=Path(call('git','rev-parse','--show-toplevel'))
os.chdir(root)
def require(condition,message):
    if not condition: raise SystemExit(message)
require(not call('git','status','--porcelain'),'Start with a clean worktree.')
commit=call('git','rev-parse','HEAD')
run=json.loads(call('gh','run','view',str(args.ci_run),'--repo',repo,'--json','headSha,jobs,url,conclusion,workflowName'))
require(run['headSha']==commit and run['conclusion']=='success' and run['workflowName']=='Lab','Missing a successful Lab run on this exact commit.')
jobs={j['name']:j['conclusion'] for j in run['jobs']}
for name in ['lab-ci','lab lint, typecheck, build']+['lab test (shard %d/6)'%n for n in range(1,7)]:
    require(jobs.get(name)=='success','Missing successful '+name)
for pkg in ['lab-client','lab-kit']:
    directory='lab/packages/'+pkg
    spec=json.loads((root/directory/'package.json').read_text())
    destination=out/pkg
    destination.mkdir(parents=True,exist_ok=False)
    version=spec['version']
    basename='adam0white-'+pkg+'-'+version+'.tgz'
    tag=pkg+'-v'+version
    tree=call('git','rev-parse',commit+':'+directory)
    subprocess.run(['npm','pack','--silent','--pack-destination',str(destination)],cwd=root/directory,check=True)
    require(not call('git','status','--porcelain'),'Prepack changed files.')
    base=destination/basename
    data=base.read_bytes()
    rows=[]
    with tarfile.open(base,'r:gz') as tf:
        for info in sorted(tf,key=lambda t:t.name):
            path=PurePosixPath(info.name)
            require(info.isfile() and str(path).startswith('package/') and '..' not in path.parts,'Bad member')
            require(info.mode in [0o644,0o755],'Unexpected member mode')
            blob=tf.extractfile(info).read()
            require(blob==(root/directory/str(path.relative_to('package'))).read_bytes(),'Member differs from tree')
            rows.append(dict(path=info.name,size=len(blob),mode=oct(info.mode),sha256=sha(blob)))
    require(len(set(row['path'] for row in rows))==len(rows) and len(rows)>2,'Unexpected package layout')
    members=destination/'package-members.json'
    put(members,rows)
    manifest=destination/'artifact-manifest.json'
    put(manifest,dict(schema=1,status='RELEASE_ARTIFACT',package=spec['name'],version=version,artifact=basename,
        bytes=len(data),sha256=sha(data),sha512=hashlib.sha512(data).hexdigest(),memberCount=len(rows),
        memberManifestSha256=sha(members.read_bytes()),tag=tag,tagRepository='https://github.com/adam0white/human-framework',
        tagNote='The tag marks a human-framework commit. The package sources live in games. Consumers pin these release URLs.',
        sourceRepository='https://github.com/'+repo,sourceDirectory=directory,sourceCommit=commit,sourceTree=tree,
        sourceNote='Packed with npm pack from a clean worktree at sourceCommit. Compare the package tree with sourceTree.',
        ci=run['url'],ciConclusion=run['conclusion'],ciNote='lab-ci, build and all six shards passed for this source commit.',
        notClaimed='Packed locally. No npm publication, signature or provenance attestation is claimed.'))
    (destination/'SHA256SUMS').write_text(''.join(sha(x.read_bytes())+'  '+x.name+'\n' for x in [base,members,manifest]))
    print(tag,tree,len(data),len(rows))
