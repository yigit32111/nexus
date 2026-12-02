export type FloorplanGroup="screens"|"components"|"api"|"engines"|"billing"|"infra"|"types"|"services";
export type FloorplanNode={id:string;label:string;group:FloorplanGroup;route?:string;methods?:string[]};
export type FloorplanEdge={from:string;to:string;kind:"import"|"request"|"service"};
export type FloorplanData={schema:number;nodes:FloorplanNode[];edges:FloorplanEdge[]};
