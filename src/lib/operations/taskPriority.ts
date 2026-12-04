/** Existing strategist flag palette. Undefined/unknown is not an implicit Normal priority. */
export const operationalOrange="#FDAB3D";
export const taskPriorityFlags={
 urgent:{name:"Urgente",color:"#D83A52"},
 high:{name:"Alta",color:operationalOrange},
 normal:{name:"Normal",color:"#0073EA"},
 low:{name:"Baixa",color:"#676879"},
} as const;
export type TaskPriority=keyof typeof taskPriorityFlags;
export function taskPriorityFlag(value:unknown){
 return typeof value==="string"&&Object.hasOwn(taskPriorityFlags,value)?taskPriorityFlags[value as TaskPriority]:null;
}
