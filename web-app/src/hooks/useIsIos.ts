"use client";

import { useSyncExternalStore } from "react";
import { isIosDevice } from "../lib/ios";

const subscribe = () => () => {};

// The server cannot tell an iPad from a Mac, so the answer comes after hydration.
export const useIsIos = (): boolean =>
  useSyncExternalStore(subscribe, () => isIosDevice(navigator), () => false);
