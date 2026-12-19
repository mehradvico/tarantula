/** One scheduler per console process. File ownership is deliberately single-process. */
export function startAlertScheduler(run:(signal:AbortSignal)=>Promise<unknown>,intervalMs=60000){
 const controller=new AbortController();let pending:Promise<void>|undefined
 const tick=()=>{if(controller.signal.aborted||pending)return;pending=Promise.resolve().then(()=>run(controller.signal)).then(()=>undefined,()=>undefined).finally(()=>{pending=undefined})}
 const timer=setInterval(tick,intervalMs);timer.unref?.()
 return {tick,async close(){clearInterval(timer);controller.abort();await pending}}
}
