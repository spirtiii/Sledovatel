import type { Happening } from "./stagecraft.js";

// Sudden scenes of 0.6: the bed, the ceiling of a cave, the door, the chest. Identifiers are kept in saves.
export const scares: Happening[] = [];
export const scare = (h: Happening) => void scares.push(h);
