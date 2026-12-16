import { AuthError } from '../lib/auth.js'
export const testAccount = {id:'fixture-account',email:'fixture@example.test',firstName:'Test',lastName:'User',age:30,username:'test_user'}
export const testHeaders = { Authorization:'Bearer fixture-test-only' }
export const testAuth = {
  publicConfig:{configured:true,url:'https://fixture.supabase.co',publishableKey:'sb_publishable_fixture'},
  verify:async header=>{
    if(header!==testHeaders.Authorization)throw new AuthError(401,'AUTH_REQUIRED','Sign in.')
    return testAccount
  },
}
