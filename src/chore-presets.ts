export const foods = [
  { item:'apple', label:'Slice a red apple for a snack' },
  { item:'pear', label:'Slice a pear for the fruit plate' },
  { item:'peach', label:'Slice a peach for breakfast' },
  { item:'banana', label:'Slice a banana onto the cutting board' },
  { item:'cake', label:'Cut the layer cake into slices' },
  { item:'cucumber', label:'Slice a cucumber for lunch' },
  { item:'cheese', label:'Cut slices of cheese for a sandwich' },
  { item:'kiwi', label:'Slice a kiwi for the fruit plate' },
  { item:'tomato', label:'Slice a tomato for lunch' },
  { item:'carrot', label:'Cut a carrot into rounds' },
] as const;
export type Food = typeof foods[number]['item'];

export const cleanups = [
  { item:'table', label:'Polish spots on the tabletop' },
  { item:'plate', label:'Clean crumbs off a ceramic plate' },
  { item:'scarf', label:'Brush lint from the wool scarf' },
  { item:'glass', label:'Polish water spots off a glass tray' },
  { item:'napkin', label:'Blot stains off the linen napkin' },
  { item:'cutting-board', label:'Clean crumbs from the cutting board' },
  { item:'tray', label:'Polish the copper serving tray' },
  { item:'tile', label:'Wipe splashes off a ceramic tile' },
] as const;
export type Cleanup = typeof cleanups[number]['item'];
