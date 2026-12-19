import {it,expect} from 'vitest'
import {diagnosticRoute,diagnosticDevice,diagnosticProperties} from '../src/diagnostics'
it('retains only public route templates and coarse device classes',()=>{
 expect(diagnosticRoute('/store/products/123?token=secret')).toBe('/store/products/:id')
 expect(diagnosticRoute('/reserve/order-123')).toBe('unknown')
 expect(diagnosticDevice('Mozilla/5.0 (Windows NT 10.0)')).toBe('desktop')
 const p=diagnosticProperties('$error',{page_route:'/payment',device_class:'mobile',line:1,column:2,message:'secret',url:'secret'})!
 expect(p.page_route).toBe('/payment');expect(p.device_class).toBe('mobile');expect(p).not.toHaveProperty('url');expect(p).not.toHaveProperty('message')
})
