/** The languages of the examples, in the order of the SDK tabs. `fence` marks the code in the Markdown. */
export const LANGUAGES = [
  { id: 'js', label: 'JavaScript', fence: 'ts' },
  { id: 'native', label: 'React Native', fence: 'tsx' },
  { id: 'dart', label: 'Flutter', fence: 'dart' },
  { id: 'kotlin', label: 'Kotlin', fence: 'kotlin' },
  { id: 'swift', label: 'Swift', fence: 'swift' },
  { id: 'php', label: 'Laravel', fence: 'php' },
  { id: 'curl', label: 'curl', fence: 'bash' },
] as const;
export type Language = (typeof LANGUAGES)[number]['id'];
