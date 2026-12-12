const privateRoutes=[
 {path:"/api/memory",method:"GET",allowed:[503],disabled:true},
 {path:"/api/memory",method:"POST",allowed:[503],disabled:true},
 {path:"/api/gems/index",method:"POST",allowed:[503],disabled:true},
 {path:"/api/image/assets/00000000-0000-4000-8000-000000000001",method:"GET",allowed:[404]},
].map(route=>({...route,privateResponse:true}));
export const scenarios=[
 ...["/","/login","/manifest.webmanifest","/icon.svg"].map(path=>({path,method:"GET",allowed:[200]})),
 ...["/workspace","/admin","/dashboard"].map(path=>({path,method:"GET",allowed:[302,303,307,308,401,404]})),
 ...["/api/chat","/api/artifacts","/api/research","/api/share","/api/gems/docs"].map(path=>({path,method:"POST",allowed:[401]})),
 {path:"/api/image",method:"POST",allowed:[410]},
  ...["/api/status","/api/models"].map(path=>({path,method:"GET",allowed:[401]})),
 {path:"/api/gems/docs",method:"DELETE",allowed:[401]},
 {path:"/api/chat",method:"POST",allowed:[401],body:{comparison:true,model:"auto",messages:[{role:"user",content:"test"}]}},
 {path:"/api/research",method:"POST",allowed:[401],body:{query:"test",scope:"academic"}},
 ...privateRoutes
];
