/** Explicit fixture-only environment. Never inherit provider, payment or database credentials. */
export function fixtureEnvironment(source,platform){
 const env={};
 for(const key of ["PATH","Path","SystemRoot","WINDIR","HOME","USERPROFILE","TMP","TEMP","TMPDIR","PLAYWRIGHT_BROWSERS_PATH","CI"])if(source[key])env[key]=source[key];
 Object.assign(env,{NODE_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"test-placeholder",NEXT_TELEMETRY_DISABLED:"1",SMOKE_URL:"http://127.0.0.1:3001"});
 env.NEXT_PUBLIC_APP_URL=env.SMOKE_URL;
 // The Linux CI image provides C.UTF-8. Preserve Unicode filename handling in
 // native browsers even though the parent environment is intentionally filtered.
 if(platform==="linux"){env.LANG="C.UTF-8";env.LC_ALL="C.UTF-8";}
 if(source.NEXUS_UI_SCREENSHOTS==="1")env.NEXUS_UI_SCREENSHOTS="1";
 const commit=source.NEXUS_TEST_BUILD_COMMIT;
 if(commit&&/^[a-f0-9]{40}$/.test(commit)){env.RENDER_GIT_COMMIT=commit;env.EXPECTED_BUILD_COMMIT=commit;}
 return env;
}
