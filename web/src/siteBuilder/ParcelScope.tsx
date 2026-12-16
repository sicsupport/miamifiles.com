import {useState, type ReactNode} from "react";
import {ParcelSelection,type Point} from "./parcelSelection";

export function ParcelScope({children}:{children:ReactNode}) {
  const [selected,choose]=useState<Point>();
  return <ParcelSelection.Provider value={{selected,choose}}>{children}</ParcelSelection.Provider>;
}
