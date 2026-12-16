const o=t=>(t||"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""),c=(t,s)=>{const r=o(s||"");return r?`/instructor/${r}`:`/instructor/${t}`};export{c as i,o as s};
