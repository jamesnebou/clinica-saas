"use client";

import { createContext, useContext } from "react";
import { placeText } from "@/lib/public-site/place.mjs";

const PlaceContext = createContext("estetica");

export function PlaceProvider({ segment, children }) {
  return <PlaceContext.Provider value={segment || "estetica"}>{children}</PlaceContext.Provider>;
}

export function usePlaceText() {
  const segment = useContext(PlaceContext);
  return (text) => placeText(text, segment);
}
