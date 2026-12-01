import { cleanups, foods, type Cleanup, type Food } from "./chore-presets";

export type Task = { id: string; label: string; station: string; action: string; item?: Food|Cleanup; variant?:number; steps: number };

const chores: Omit<Task, "id">[] = [
  { station: "Laundry basket", action: "fold", label: "Fold the laundry and tuck it into the basket", steps: 3 },
  { station: "Laundry basket", action: "sort", label: "Sort a pile of socks by colour", steps: 4 },
  { station: "Table", action: "slice", label: "Slice an apple for a snack", steps: 4 },
  { station: "Table", action: "polish", label: "Polish the tabletop", steps: 3 },
  { station: "Stove", action: "stir", label: "Stir a little pot of soup", steps: 3 },
  { station: "Stove", action: "wipe", label: "Wipe crumbs from the stove", steps: 4 },
  { station: "Bed", action: "smooth", label: "Straighten the quilt", steps: 4 },
  { station: "Bed", action: "fluff", label: "Fluff the pillows", steps: 2 },
  { station: "Sofa", action: "stack", label: "Stack the cushions into a pile", steps: 3 },
  { station: "Sofa", action: "dust", label: "Dust between the cushions", steps: 4 },
  { station: "Letter board", action: "pin", label: "Pin a new decoration to the wall", steps: 3 },
  { station: "Letter board", action: "paint", label: "Paint a star above the board", steps: 4 },
];

export function villageDay(now = Date.now()): string {
  return new Date(now + (3 * 60 - 5) * 60_000).toISOString().slice(0, 10);
}

export function legacyDailyTasks(seed: number, day: string): Task[] {
  let number = (seed ^ Number(day.replace(/-/g, ""))) >>> 0;
  const random = () => {
    number = (Math.imul(number, 1664525) + 1013904223) >>> 0;
    return number / 4294967296;
  };
  const count = 20 + Math.floor(random() * 37);
  const tasks: Task[] = [];
  while (tasks.length < count) {
    const shuffled = [...chores];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    for (const task of shuffled) {
      if (tasks.length >= count) break;
      if (tasks[tasks.length - 1]?.action === task.action) continue;
      tasks.push({ ...task, id: task.action + "-" + tasks.length });
    }
  }
  const food=([
    {item:'apple',label:'Slice an apple for a snack'},
    {item:'banana',label:'Slice a banana onto the cutting board'},
    {item:'cake',label:'Cut the layer cake into slices'}
  ] as const);
  let next=(seed ^ Number(day.replace(/-/g,'')))>>>0;
  return tasks.map(task=>task.action==='slice'?{...task,...food[next++%food.length]!}:task);
}

const variations: Record<string, readonly string[]> = {
 fold:["Fold a kitchen towel","Fold a linen napkin","Fold a striped scarf","Fold a cloth apron","Fold a cotton handkerchief"],
 sort:["Match the dotted socks","Match the wool socks","Sort the cloth swatches","Pair the striped socks"],
 slice:["Slice a pear for a snack","Cut a peach into wedges","Slice a banana onto the board","Divide a sponge cake into slices","Slice a cucumber for lunch"],
 polish:["Polish the table’s front edge","Buff the tabletop near the window","Polish around the cutting board","Buff the far end of the table"],
 stir:["Stir a pot of tomato soup","Stir the porridge","Stir a pan of cocoa","Mix a pot of berry compote","Stir the vegetable broth"],
 wipe:["Wipe the left burner","Clean the right burner","Wipe the oven handle","Clean the stove’s front edge"],
 smooth:["Smooth the quilt by the pillow","Straighten the quilt’s folded edge","Smooth the foot of the quilt","Straighten the blanket by the wall"],
 fluff:["Fluff the left pillow","Fluff the right pillow","Fluff the spare cushion"],
 stack:["Stack the teal cushions","Restack the sofa cushions","Arrange two sofa cushions"],
 dust:["Dust the sofa arm","Brush off the sofa seat","Dust along the sofa back"],
 pin:["Pin a paper flower to the board","Hang a paper moon","Pin a coloured paper flag","Put a leaf postcard on the board"],
 paint:["Paint a small comet over the board","Paint a crescent above the board","Paint a stripe beside the board","Paint a little sun above the board"]
};

export function dailyTasks(seed: number, day: string, usePresets = false): Task[] {
  const count=legacyDailyTasks(seed,day).length;
  let state=(seed ^ Number(day.replace(/-/g,"")) ^ 0x7cf891a) >>> 0;
  const cutFoods=['apple','pear','peach','banana','cake','cucumber'] as const;
  const pool=chores.flatMap(chore=>[chore.label,...variations[chore.action]!].map((label,index)=>({
    ...chore,label,variant:index,id:chore.action+'-catalog-'+index
  })));
  const knownFoods={apple:'apple',banana:'banana',cake:'cake'} as const;
  for(const entry of pool.filter(task=>task.action==='slice')){
    const candidate=cutFoods[entry.variant];
    if(candidate && candidate in knownFoods)entry.item=knownFoods[candidate as keyof typeof knownFoods];
    else {
      entry.item='apple';
      entry.label=['Slice an apple for a snack','Cut a tart apple into wedges','Slice an apple for the fruit plate','Slice a banana onto the board','Divide a sponge cake into slices','Slice a sweet apple for dessert'][entry.variant]!;
    }
  }
  if(usePresets){
    for(let i=pool.length-1;i>=0;i--)if(['slice','polish'].includes(pool[i]!.action))pool.splice(i,1);
    foods.forEach((food,variant)=>pool.push({ ...food, station:'Table', action:'slice', steps:4, variant, id:'slice-preset-'+variant }));
    cleanups.forEach((item,variant)=>pool.push({ ...item, station:'Table', action:'polish', steps:3, variant, id:'clean-preset-'+variant }));
  }
  const selected: Task[]=[];
  for(let i=0;i<count;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const eligible=pool.filter(task=>task.station!==selected[selected.length-1]?.station);
    const task=(eligible.length?eligible:pool)[state%(eligible.length||pool.length)]!;
    selected.push(task);
    pool.splice(pool.indexOf(task),1);
  }
  return selected;
}
