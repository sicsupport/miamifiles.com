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
createRoot(document.getElementById("root")!).render(
  location.search === "?edit"
    ? <Puck config={config} data={data} overrides={{headerActions:()=> <span>Local demo · Changes reset on reload</span>}}/>
    : <Render config={config} data={data}/>
);
