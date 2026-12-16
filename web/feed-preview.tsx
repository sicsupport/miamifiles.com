import "./src/index.css";
import {createRoot} from "react-dom/client";
import {Puck, Render, type Data} from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import {config} from "./src/siteBuilder/config";

const type = location.search === "?rss" ? "RssSubscriber" : "CarouselColumns";
const props = structuredClone(config.components[type].defaultProps!);
if(type==="CarouselColumns"){
  for(const key of ["left","middle","right"]) props[key][0].props.id="preview-"+key;
}
const data:Data = {root:{},content:[{type,props:{...props,id:"preview"}}]};
if(location.search.includes("map")) data.content.unshift({type:"ParcelMap",props:{id:"map",...config.components.ParcelMap.defaultProps}});
createRoot(document.getElementById("root")!).render(
  location.search.includes("edit")
    ? <Puck config={config} data={data} overrides={{headerActions:()=> <span>Local demo · Changes reset on reload</span>}}/>
    : <Render config={config} data={data}/>
);
