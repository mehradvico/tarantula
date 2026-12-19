import {appIdentityOwner,changeAppIdentity} from '../../utils/appIdentity.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);await appIdentityOwner(event);return changeAppIdentity(event,await readSqlBody(event,8192))})
