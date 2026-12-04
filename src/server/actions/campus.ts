"use server";

import { runAction } from "../request";
import * as campus from "../services/campus";

export async function addProgram(input: unknown) {
  return runAction((actor) => campus.addProgram(actor, input));
}

export async function importPrograms(input: unknown) {
  return runAction((actor) => campus.importPrograms(actor, input));
}

export async function renameFaculty(facultyId: unknown, name: unknown) {
  return runAction((actor) => campus.renameFaculty(actor, facultyId, name));
}

export async function deleteFaculty(facultyId: unknown) {
  return runAction((actor) => campus.deleteFaculty(actor, facultyId));
}

export async function updateProgram(programId: unknown, input: unknown) {
  return runAction((actor) => campus.updateProgram(actor, programId, input));
}

export async function deleteProgram(programId: unknown) {
  return runAction((actor) => campus.deleteProgram(actor, programId));
}

export async function addDivision(input: unknown) {
  return runAction((actor) => campus.addDivision(actor, input));
}

export async function renameDivision(divisionId: unknown, name: unknown) {
  return runAction((actor) => campus.renameDivision(actor, divisionId, name));
}

export async function countDivisionMembers(divisionId: unknown) {
  return runAction((actor) => campus.countDivisionMembers(actor, divisionId));
}

export async function deleteDivision(divisionId: unknown, replacementId: unknown) {
  return runAction((actor) => campus.deleteDivision(actor, divisionId, replacementId));
}

export async function updateCampusProfile(input: unknown) {
  return runAction((actor) => campus.updateCampusProfile(actor, input));
}
