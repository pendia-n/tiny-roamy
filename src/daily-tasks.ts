export type Task = { id: string; label: string; station: string; action: string; item?: 'apple'|'banana'|'cake'; steps: number };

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

export function dailyTasks(seed: number, day: string): Task[] {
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
