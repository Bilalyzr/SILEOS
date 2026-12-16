const r=()=>{const e=localStorage.getItem("auth-storage");if(e)try{const{state:t}=JSON.parse(e);return(t==null?void 0:t.accessToken)||""}catch{return""}return""};export{r as g};
