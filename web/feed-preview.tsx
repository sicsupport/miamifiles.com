import {createRoot} from "react-dom/client";
import {Render} from "@puckeditor/core";
import {config} from "./src/siteBuilder/config";
const sample = location.search === "?rss";
const type = sample ? "RssSubscriber" : "VerticalFeeds";
createRoot(document.getElementById("root")!).render(<Render config={config} data={{root:{},content:[{type,props:{id:"preview",...config.components[type].defaultProps}}]}}/>);
