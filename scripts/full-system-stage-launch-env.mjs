import {fixtureEnvironment} from "./full-system-fixture-env.mjs";
import {stageConfig} from "./full-system-stage-lib.mjs";
import {stageLoginPair,dedicatedStageRef,stagingWorkflowMetadata} from "./full-system-stage-accounts-lib.mjs";
const productionProject="wjipudmyijqjpfmqztty";
const exampleProject="example";
export const stageOrigin="http://127.0.0.1:3002";
/** Only explicitly named staging values can reach the local application. */
export function stageLaunchEnvironment(source,platform){
 const config=stageConfig(source);
 if(!config)throw Error("Explicit stage selection, two disposable IDs and exact commit required.");
 const ref=source.NEXUS_TEST_STAGE_PROJECT_REF??"";
 if(!/^[a-z0-9]{20}$/.test(ref)||ref===productionProject||ref===exampleProject)throw Error("A distinct dedicated Supabase project reference is required.");
 const pub=source.NEXUS_TEST_STAGE_PUBLISHABLE_KEY??"",secret=source.NEXUS_TEST_STAGE_SECRET_KEY??"";
 if(!/^sb_publishable_[A-Za-z0-9_-]{12,256}$/.test(pub)||!/^sb_secret_[A-Za-z0-9_-]{12,256}$/.test(secret))throw Error("Dedicated staging publishable and secret keys are required.");
 const key=source.NEXUS_TEST_STAGE_OPENROUTER_KEY??"";
 if(config.freeProvider&&!/^sk-or-v1-[A-Za-z0-9_-]{16,256}$/.test(key))throw Error("Dedicated zero-spend staging OpenRouter key required.");
 const app=fixtureEnvironment(source,platform);
 delete app.SMOKE_URL;
 delete app.EXPECTED_BUILD_COMMIT;
 Object.assign(app,{
  NEXT_PUBLIC_SUPABASE_URL:"https://"+ref+".supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:pub,
  SUPABASE_SECRET_KEY:secret,
  NEXT_PUBLIC_APP_URL:stageOrigin,
  AI_BASE_URL:"https://openrouter.ai/api/v1",
  AI_MODEL:"auto",
  NEXUS_DURABLE_MEMORY_ENABLED:config.providerOnly?"false":"true",
  NEXUS_DURABLE_MEMORY_ALL_USERS:"false",
  NEXUS_CANVAS_CLOUD_ENABLED:config.providerOnly?"false":"true",
  NEXUS_CANVAS_CLOUD_ALL_USERS:"false",
  NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:[config.a,config.b].join(","),
  NEXUS_DURABLE_KNOWLEDGE_ENABLED:"false",
  NEXUS_SEMANTIC_EMBEDDINGS:"false",
  NEXUS_IMAGE_STORAGE_ENABLED:"false",
  NEXUS_IMAGE_STORAGE_WRITE_ENABLED:"false",
  NEXUS_IMAGE_STORAGE_DELETE_ENABLED:"false",
  NEXUS_OPENAI_SPECIAL_ENABLED:"false",
  NEXUS_PAID_STREAMING_ENABLED:"false",
 });
 if(config.freeProvider)app.OPENROUTER_API_KEY=key;
 const client=fixtureEnvironment(source,platform);
 delete client.SMOKE_URL;
 for(const name of ["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","RENDER_GIT_COMMIT","EXPECTED_BUILD_COMMIT"])delete client[name];
 Object.assign(client,{
  NEXUS_TEST_STAGE_LAUNCHED:"yes",
  NEXUS_TEST_ISOLATED_ONLY:"yes",
  NEXUS_TEST_ACCOUNT_A:config.a,NEXUS_TEST_ACCOUNT_B:config.b,
  NEXUS_TEST_BUILD_COMMIT:config.commit,
  NEXUS_TEST_FREE_PROVIDER:config.freeProvider?"yes":"no",
  NEXUS_TEST_STAGE_MODE:config.providerOnly?"provider":"all",
 });
 const pair=stageLoginPair(source);
 const workflowMetadata=stagingWorkflowMetadata(source);
 if(Object.keys(workflowMetadata).length&&!pair)throw Error("Workflow requires synthetic login pair.");
 if(pair){
  Object.assign(client,{NEXUS_TEST_PROVISION_ACCOUNTS:"yes",NEXUS_TEST_STAGE_PROJECT_REF:dedicatedStageRef,NEXUS_TEST_SYNTHETIC_EMAIL_A:pair[0].email,NEXUS_TEST_SYNTHETIC_PASSWORD_A:pair[0].password,NEXUS_TEST_SYNTHETIC_EMAIL_B:pair[1].email,NEXUS_TEST_SYNTHETIC_PASSWORD_B:pair[1].password});
 }
 Object.assign(client,workflowMetadata);
 return {app,client,config};
}
