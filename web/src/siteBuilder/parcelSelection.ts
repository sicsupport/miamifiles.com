import {createContext} from "react";

export type Point = {
  id:string; lat:number; lng:number; title:string; address:string; folio:string;
  group:string; folios:string[]; related:Record<string,string[]>;
};
export const ParcelSelection=createContext<{
  selected?:Point;
  choose:(point?:Point)=>void;
}>({choose:()=>{}});
