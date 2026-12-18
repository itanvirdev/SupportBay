import TextArea from "antd/es/input/TextArea";
import { useEffect, useId, useRef } from "react";

declare global {
	interface Window {
		wp?: { editor?: { initialize: (id: string, settings: object) => void; remove: (id: string) => void } };
		tinymce?: {
			get: (id: string) => {
				getContent: () => string;
				setContent: (value: string) => void;
				insertContent: (content: string) => void;
			} | null;
		};
	}
}

interface Props {
	value: string;
	onChange: (value: string) => void;
	disabled?: boolean;
	placeholderOptions?: string[];
	showSavedReplies?: boolean;
	onSavedRepliesClick?: () => void;
}
const EMPTY_PLACEHOLDERS: string[] = [];

export function RichTextEditor({
	value,
	onChange,
	disabled = false,
	placeholderOptions = EMPTY_PLACEHOLDERS,
	showSavedReplies = false,
	onSavedRepliesClick,
}: Props) {
	const id = `sbay-editor-${useId().replace(/:/g, "")}`;
	const changeRef = useRef(onChange);
	changeRef.current = onChange;
	const savedRepliesRef = useRef(onSavedRepliesClick);
	savedRepliesRef.current = onSavedRepliesClick;
	const savedRepliesEnabled = showSavedReplies && Boolean(onSavedRepliesClick);
	useEffect(() => {
		window.wp?.editor?.initialize(id, {
			mediaButtons: false,
			quicktags: false,
			tinymce: {
				menubar: false,
				statusbar: true,
				height: 180,
				plugins: "lists link textcolor",
				toolbar1: `bold italic underline bullist numlist alignleft aligncenter alignright link forecolor removeformat${savedRepliesEnabled ? " sbaysavedreplies" : ""}${placeholderOptions.length ? " sbayplaceholders" : ""}`,
				valid_elements: "p[style],br,strong/b,em/i,u,ul,ol,li,div[style],span[style],a[href|target|rel]",
				invalid_elements: "script,style,table,iframe,video,audio,object,embed,img",
				setup: (editor: {
					on: (events: string, callback: () => void) => void;
					getContent: () => string;
					addButton: (name: string, settings: { text?: string; type?: string; icon?: boolean; classes?: string; onclick?: () => void; menu?: Array<{ text: string; onclick: () => void }> }) => void;
					insertContent: (content: string) => void;
				}) => {
					if (savedRepliesEnabled) {
						editor.addButton("sbaysavedreplies", {
							text: "Saved Replies",
							onclick: () => savedRepliesRef.current?.(),
						});
					}
					if (placeholderOptions.length) {
						editor.addButton("sbayplaceholders", {
							type: "menubutton",
							text: "Placeholders",
							icon: false,
							menu: placeholderOptions.map(placeholder => ({
								text: `{{${placeholder}}}`,
								onclick: () => {
									editor.insertContent(`{{${placeholder}}}`);
									changeRef.current(editor.getContent());
								},
							})),
						});
					}
					editor.on("change input undo redo", () => changeRef.current(editor.getContent()));
				},
			},
		});
		return () => window.wp?.editor?.remove(id);
	}, [id, placeholderOptions, savedRepliesEnabled]);

	useEffect(() => {
		const editor = window.tinymce?.get(id);
		if (editor && editor.getContent() !== value) editor.setContent(value);
	}, [id, value]);

	return (
		<div className="wp-editor-container sbay-editor-container">
			<TextArea id={id} defaultValue={value} disabled={disabled} />
		</div>
	);
}
