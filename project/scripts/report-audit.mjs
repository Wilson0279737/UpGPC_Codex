import {spawnSync} from 'node:child_process';
for(const args of [['audit','--omit=dev','--json'],['audit','--json']]){
 const result=spawnSync('npm',args,{encoding:'utf8',timeout:90000,maxBuffer:5*1024*1024});
 try {
  const audit=JSON.parse(result.stdout);
  if(audit.error) {console.log('Audit unavailable:',audit.error.code||'unknown');continue;}
  console.log('AUDIT '+args.join(' ')+': '+JSON.stringify(audit.metadata?.vulnerabilities||{}));
  for(const [name,v] of Object.entries(audit.vulnerabilities||{})){
   console.log('ADVISORY '+JSON.stringify({name,severity:v.severity,range:v.range,via:v.via.map(x=>typeof x==='string'?x:{title:x.title,url:x.url,severity:x.severity,range:x.range}),fixAvailable:v.fixAvailable}));
  }
 }catch{console.log('Audit could not be completed; exit='+result.status);}
}

// Record exact registry metadata for targeted lockfile repairs without changing CI dependencies.
for (const spec of ['cross-spawn@7.1.1','minimatch@11.0.10']) {
 const result=spawnSync('npm',['view',spec,'version','dist','dependencies','engines','license','funding','--json'],{encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
 try {console.log('PATCH_METADATA '+spec+' '+JSON.stringify(JSON.parse(result.stdout)));}catch{console.log('PATCH_METADATA unavailable for '+spec);}
}
