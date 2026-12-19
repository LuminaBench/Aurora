// Timeline values are integer frames on a 30 fps timebase. Ends are exclusive.
export const FPS = 30;
export type Motion =
  "Still" | "Rise" | "Pop" | "Zoom" | "Pan" | "Slide" | "Spin";
export type Pose = {
  x: number;
  y: number;
  zoom: number;
  angle: number;
  opacity: number;
};
export type Clip = Pose & {
  id: string;
  kind: "video" | "photo" | "page" | "audio" | "caption" | "title";
  name: string;
  start: number;
  length: number;
  offset: number;
  rate: number;
  lane: number; // 0 main gapless, 1+ overlays, -1 and below audio
  asset?: string;
  page?: string;
  text?: string;
  color?: string;
  background?: string;
  size?: number;
  muted: boolean;
  hidden: boolean;
  locked: boolean;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  fit: "cover" | "contain";
  motion: Motion;
  keys: (Pose & { frame: number })[];
  transition?: "Dissolve" | "Wipe" | "Dip";
  overlap?: number;
  silent?: boolean;
  frozen?: boolean;
  holdFrame?: number;
  solo?: boolean;
  levels?: { frame: number; gain: number }[];
  filter?: "Original" | "Monochrome" | "Amber" | "Vivid" | "Cool" | "Soft";
  mask?: "None" | "Circle" | "Arch" | "Rounded";
  layers?: Record<
    string,
    { start: number; end: number; motion: Motion; hidden: boolean }
  >;
};
export type MovieAsset = {
  id: string;
  name: string;
  src: string;
  frames: number; // original media duration, 0 for images
  kind: "video" | "audio" | "photo";
  sound: boolean;
  thumb?: string;
  peaks?: number[];
};
export type Movie = {
  width: number;
  height: number;
  clips: Clip[];
  assets: MovieAsset[];
  markers: number[];
  background: string;
};
