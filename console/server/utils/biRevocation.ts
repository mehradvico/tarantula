const listeners=new Set<()=>void>()
export function onBiPolicyChange(close:()=>void){listeners.add(close);return ()=>listeners.delete(close)}
export function notifyBiPolicyChange(){for(const close of [...listeners]){try{close()}catch{}}}
