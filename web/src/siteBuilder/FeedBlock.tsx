import type { Config, Field } from "@puckeditor/core";
import { FeedLayout, VerticalFeeds } from "./VerticalFeeds";
import subscriptions from "./subscriptions.json";

type Block = Config["components"][string];
const options = subscriptions.map(({id,name}) => ({label:name,value:id}));
const text = {type:"text"} as const;
const content = {
  heading:text,
  rss:{type:"select",label:"RSS subscription",options:[{label:"Use Supabase feed or manual cards",value:""},...options]},
  source:{type:"select",label:"Supabase feed",options:[
    {label:"News & articles",value:"news"},{label:"Developers",value:"developers"},{label:"Manual cards",value:""},{label:"Exhibits",value:"photos"},
    {label:"Development stories",value:"stories"},{label:"Filing reviews",value:"filings"}
  ]},
  cards:{type:"array",getItemSummary:c=>c.title,arrayFields:{
    title:text,meta:text,folio:{...text,label:"Parcel folio (optional)"},body:{type:"textarea"},image:text,link:text
  }}
} satisfies Record<string,Field>;
const controls = {
  visible:{type:"radio",label:"Visible cards",options:[1,2,3].map(value=>({value,label:String(value)}))},
  seconds:{type:"number",label:"Autoplay seconds (0 disables, minimum 3)",min:0}
} satisfies Record<string,Field>;
const feeds = [
  {heading:"Exhibits",source:"photos",cards:[]},
  {heading:"Land grabs & buyouts",source:"stories",cards:[]},
  {heading:"Filing reviews",source:"filings",cards:[]}
];
const playback = {visible:2,seconds:0};

export const carouselBlock: Block = {
  label:"Vertical carousel",
  fields:{...content,...controls},
  defaultProps:{...feeds[0],...playback},
  render:({heading,source,rss,cards,visible,seconds}) =>
    <VerticalFeeds columns={[{heading,source,rss,cards}]} visible={visible} seconds={seconds}/>
};

const slot = {type:"slot",allow:["VerticalCarousel","RssSubscriber"]} as const;
const starter = (index:number) => [{type:"VerticalCarousel",props:{...feeds[index],...playback}}];
export const layoutBlock: Block = {
  label:"Three carousel columns",
  fields:{left:{...slot,allow:[...slot.allow]},middle:{...slot,allow:[...slot.allow]},right:{...slot,allow:[...slot.allow]}},
  defaultProps:{left:starter(0),middle:starter(1),right:starter(2)},
  render:({left:Left,middle:Middle,right:Right,puck}) =>
    <FeedLayout editing={puck.isEditing} slots={[<Left key="left"/>,<Middle key="middle"/>,<Right key="right"/>]}/>
};

export const feedBlock: Block = {
  label:"Combined feeds (legacy)",
  permissions:{insert:false},
  fields:{
    columns:{type:"array",min:1,max:3,getItemSummary:c=>c.heading,
      defaultItemProps:{heading:"New feed",source:"",cards:[]},arrayFields:content},
    ...controls
  },
  defaultProps:{...playback,columns:feeds},
  render:({columns,visible,seconds})=><VerticalFeeds columns={columns} visible={visible} seconds={seconds}/>
};

export const rssBlock: Block = {
  label:"RSS subscriber",
  fields:{heading:text,rss:{type:"select",label:"Subscribed source",options},...controls},
  defaultProps:{heading:"Latest updates",rss:options[0]?.value,...playback},
  render:({heading,rss,visible=2,seconds=0})=><VerticalFeeds columns={[{heading,rss}]} visible={visible} seconds={seconds}/>
};
