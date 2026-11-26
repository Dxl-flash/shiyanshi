/**
 * 录制期间，实时渲染循环需要让位给录制器的回放渲染，
 * 否则两者会争夺同一块画布导致画面闪烁。
 */
export const recordingFlag = { active: false }
