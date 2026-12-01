export const furniture = [
  { id: "sofa", name: "Sofa", cost: 100 }, { id: "tv", name: "TV", cost: 90 },
  { id: "bed", name: "Bed", cost: 85 }, { id: "table", name: "Table", cost: 65 },
  { id: "stove", name: "Stove", cost: 90 }, { id: "basket", name: "Laundry basket", cost: 40 },
  { id: "board", name: "Letter board", cost: 35 }, { id: "rug", name: "Rug", cost: 45 },
  { id: "lamp", name: "Lamp", cost: 50 }, { id: "plant", name: "Planter", cost: 45 },
  { id: "painting", name: "Landscape painting", cost: 45 },
  { id: "vase", name: "Ceramic vase", cost: 55 },
  { id: "david", name: "King David sculpture", cost: 125 },
] as const;
export type Furniture = typeof furniture[number]["id"];
export type Furnishings = Partial<Record<Furniture,number>>;
export const palettes = [
  {name:"Terracotta", color:0xb75948}, {name:"Seaglass",color:0x519785},
  {name:"Bluebell",color:0x698fbd}, {name:"Marigold",color:0xe9a64b},
  {name:"Mulberry",color:0xa2699f}, {name:"Olive",color:0x859256},
];
export const styles = ["Classic", "Scalloped"] as const;
export const skin = [0xe7ac82,0xb77956,0x77523c,0xf2c09b];
export const clothes = [0x456da0,0xbe6357,0x518a77,0xe3aa55,0xa67daa,0x40525b];
export const hair = [0x624137,0x2d2330,0xba8a4c,0x904537];
export type Look = { skin:number; clothes:number; hair:number; hat:number };
export const defaultLook:Look = {skin:0,clothes:0,hair:0,hat:0};
