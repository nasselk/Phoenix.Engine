export type { EditorState, EditorTool, EngineEditorProps } from "./EngineEditor.types";
export { bindEditor, editor } from "./state.svelte";
import type { EngineEditorProps } from "./EngineEditor.types";
declare const EngineEditor: import("svelte").Component<EngineEditorProps, {}, "">;
type EngineEditor = ReturnType<typeof EngineEditor>;
export default EngineEditor;
//# sourceMappingURL=EngineEditor.d.svelte.ts.map