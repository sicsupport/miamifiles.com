import {test} from "node:test";
import assert from "node:assert/strict";
import {parseFeed} from "./rss.mjs";
const source={name:"Sample",url:"https://example.org/feed"};
test("RSS collapses duplicate links and returns plain text",()=>{
  const item="<item><title>A &amp; B</title><link>/a</link><description><![CDATA[<b>Story</b>]]></description></item>";
  assert.deepEqual(parseFeed("<rss><channel>"+item+item+"</channel></rss>",source),
    [{title:"A & B",body:"Story",link:"https://example.org/a",meta:"Sample"}]);
});
test("Atom ignores unsafe links",()=>{
  const [card]=parseFeed('<feed><entry><title>Update</title><link href="javascript:void(0)"/><summary>Summary</summary></entry></feed>',source);
  assert.equal(card.link,undefined);
  assert.equal(card.body,"Summary");
});
test("Invalid responses cannot replace cached cards",()=>{
  for(const xml of ["<html/>","<rss/>","<rss>","<!DOCTYPE rss><rss/>"])
    assert.throws(()=>parseFeed(xml,source));
});
