/** The question a skill's page opens on, asked for by the screen that leads there (Home). Taken once. */
let wanted: { skill: string; id: string } | null = null;
export const openOnQuestion = (skill: string, id: string) => void (wanted = { skill, id });
export const wantedQuestion = (skill: string) => (wanted?.skill === skill ? wanted.id : null);
export const questionOpened = () => void (wanted = null);
