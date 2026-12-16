import {ParcelScope} from "./ParcelScope";
import { Suspense } from "react";
import { ParcelMap } from "./LazyParcelMap";
import { carouselBlock, layoutBlock, feedBlock, rssBlock } from "./FeedBlock";
import type { Config } from "@puckeditor/core";
import "../App.css";

export const aboutSectionDefaults = {
  heading: "About MiamiFiles",
  body: "MiamiFiles brings together stories and resources from across Miami.",
};

const text = { type: "text" } as const;
const paragraph = { type: "textarea" } as const;

export const config: Config = {
  root:{render:({children}:{children:React.ReactNode})=><ParcelScope>{children}</ParcelScope>},
  components: {
    ParcelMap: {
      label: "Parcel map",
      fields: {heading:text,height:{type:"number",label:"Height in pixels",min:360,max:900}},
      defaultProps:{heading:"Miami parcel explorer",height:520},
      render:({heading,height})=><Suspense fallback={<p>Loading map…</p>}><ParcelMap heading={heading} height={height}/></Suspense>
    },
    VerticalCarousel: carouselBlock,
    CarouselColumns: layoutBlock,
    VerticalFeeds: feedBlock,
    RssSubscriber: rssBlock,
    Masthead: {
      fields: { brand: text, tagline: text, login: text },
      defaultProps: { brand: "MiamiFiles", tagline: "Discover. Connect. Share.", login: "Log in" },
      render: ({ brand, tagline, login, puck }) => (
        <header className="site-header">
          <div className="brand"><h1>{brand}</h1><p>{tagline}</p></div>
          <button className="login-button" onClick={() => {
            if (!puck.isEditing && !location.pathname.startsWith("/admin")) location.assign("/login");
          }}>{login}</button>
        </header>
      ),
    },
    HeadingBlock: {
      label: "Hero heading",
      fields: { text: { ...text, label: "Headline" }, body: paragraph, action: text },
      defaultProps: { text: "Welcome to MiamiFiles", body: "Discover the people, places, ideas, and stories of Miami.", action: "Explore" },
      render: ({ text, body, action }) => (
        <section className="hero">
          <div className="hero-content">
            <h2>{text}</h2><p>{body}</p>
            <button className="explore-button" onClick={() => document.querySelector(".content-area")?.scrollIntoView()}>{action}</button>
          </div>
        </section>
      ),
    },
    Featured: {
      fields: { heading: text, category: text, title: text, summary: paragraph, link: text, introduction: text, body: paragraph },
      defaultProps: { heading: "Featured", category: "COMMUNITY", title: "Discover Miami", summary: "A place to explore local stories, resources, projects, and the people making things happen.", link: "Explore more →", introduction: "Explore MiamiFiles", body: "A growing collection of content and resources for our community." },
      render: ({ heading, category, title, summary, link, introduction, body }) => (
        <section className="content-area">
          <div className="featured-column">
            <h2>{heading}</h2>
            <article className="content-card">
              <div className="card-image" />
              <div className="card-body">
                <span className="category">{category}</span>
                <h3>{title}</h3><p>{summary}</p><a href="#">{link}</a>
              </div>
            </article>
          </div>
          <div className="main-column"><h2>{introduction}</h2><p>{body}</p></div>
        </section>
      ),
    },
    AboutSection: {
      fields: { heading: text, body: paragraph },
      defaultProps: aboutSectionDefaults,
      render: ({ heading, body }) => <section className="card-body"><h2>{heading}</h2><p>{body}</p></section>,
    },
    Footer: {
      fields: { text },
      defaultProps: { text: "MiamiFiles · Discover something new." },
      render: ({ text }) => <footer><p>{text}</p></footer>,
    },
  },
};
