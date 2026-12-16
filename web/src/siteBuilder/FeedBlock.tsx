import type { Config } from "@puckeditor/core";
import { VerticalFeeds } from "./VerticalFeeds";

import subscriptions from "./subscriptions.json";
const options=subscriptions.map(({id,name})=>({label:name,value:id}));
const text={type:"text"} as const;
export const feedBlock: Config["components"][string] = {
  label:"Vertical feed carousel",
  fields:{
    columns:{type:"array",min:1,max:3,getItemSummary:c=>c.heading,
      defaultItemProps:{heading:"New feed",source:"",cards:[]},
      arrayFields:{heading:text,
        rss:{type:"select",label:"RSS subscription",options:[{label:"Use Supabase feed or manual cards",value:""},...options]},
        source:{type:"select",label:"Supabase feed",options:[
          {label:"Manual cards",value:""},{label:"Exhibits",value:"photos"},
          {label:"Development stories",value:"stories"},{label:"Filing reviews",value:"filings"}
        ]},
        cards:{type:"array",getItemSummary:c=>c.title,arrayFields:{
          title:text,meta:text,body:{type:"textarea"},image:text,link:text
        }}}},
    visible:{type:"radio",label:"Cards per column",options:[1,2,3].map(value=>({value,label:String(value)}))},
    seconds:{type:"number",label:"Autoplay seconds (0 disables, minimum 3)",min:0}
  },
  defaultProps:{visible:2,seconds:0,columns:[
    {heading:"Exhibits",source:"photos",cards:[]},
    {heading:"Land grabs & buyouts",source:"stories",cards:[]},
    {heading:"Filing reviews",source:"filings",cards:[]}
  ]},
  render:({columns,visible,seconds})=><VerticalFeeds columns={columns} visible={visible} seconds={seconds}/>
};

export const rssBlock: Config["components"][string] = {
  label:"RSS subscriber",
  fields:{
    heading:text,
    rss:{type:"select",label:"Subscribed source",options},
  },
  defaultProps:{heading:"Latest updates",rss:options[0]?.value},
  render:({heading,rss})=><VerticalFeeds columns={[{heading,rss}]} visible={2} seconds={0}/>
};
