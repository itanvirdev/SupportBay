import { PaperClipOutlined } from "@ant-design/icons";
import { Flex, message, Upload } from "antd";
import type { UploadFile, UploadProps } from "antd";

import { useEffect, useState } from "react";
import "../styles/file-picker.scss";

interface FilePickerProps {
	files: File[];
	onChange: (files: File[]) => void;
	disabled?: boolean;
	maxSizeMb?: number;
	allowedExtensions?: string[];
	/** While files are being sent: how many have finished. Others show a progress state. */
	uploadedCount?: number;
}

const MAX_FILES = 5;
const defaultExtensions = ["jpg", "jpeg", "png", "gif", "webp", "pdf", "doc", "docx", "xls", "xlsx", "txt", "csv", "zip"];

/** Simulated client-side progress so a picked file visibly "uploads" before it is sent with the form. */
function simulateUpload({ onProgress, onSuccess }: Parameters<NonNullable<UploadProps["customRequest"]>>[0]) {
	let percent = 0;
	const timer = window.setInterval(() => {
		percent = Math.min(100, percent + 25);
		onProgress?.({ percent });
		if (percent >= 100) {
			window.clearInterval(timer);
			onSuccess?.({});
		}
	}, 120);
	return { abort: () => window.clearInterval(timer) };
}

/** Drag-and-drop attachment box with per-file upload progress, shared by every ticket form. */
export function FilePicker({ files, onChange, disabled, maxSizeMb = 20, allowedExtensions = defaultExtensions, uploadedCount }: FilePickerProps) {
	const [messageApi, holder] = message.useMessage();
	const [list, setList] = useState<UploadFile[]>([]);
	const accept = allowedExtensions.map(extension => `.${extension}`).join(",");

	// The parent clears its files after a successful submit: clear the list too.
	useEffect(() => {
		if (files.length === 0) setList(current => (current.length ? [] : current));
	}, [files.length]);

	const shown: UploadFile[] = list.map((item, index) =>
		uploadedCount !== undefined && index >= uploadedCount ? { ...item, status: "uploading" as const, percent: 60 } : item
	);

	return (
		<div className="sbay-file-picker">
			{holder}
			<Upload.Dragger
				multiple
				maxCount={MAX_FILES}
				accept={accept}
				disabled={disabled}
				fileList={shown}
				customRequest={simulateUpload}
				beforeUpload={file => {
					if (file.size / 1024 / 1024 >= maxSizeMb) {
						messageApi.error(`${file.name} is larger than ${maxSizeMb}MB.`);
						return Upload.LIST_IGNORE;
					}
					const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
					if (!allowedExtensions.includes(extension)) {
						messageApi.error(`${file.name} is not an allowed file type.`);
						return Upload.LIST_IGNORE;
					}
					if (list.length >= MAX_FILES) {
						messageApi.error(`You can attach up to ${MAX_FILES} files.`);
						return Upload.LIST_IGNORE;
					}
					return true;
				}}
				onChange={({ fileList }) => {
					setList(fileList);
					onChange(
						fileList
							.filter(item => item.originFileObj && (item.status === "uploading" || item.status === "done"))
							.map(item => item.originFileObj as File)
					);
				}}
			>
				<Flex gap={4} justify="center" align="center">
					<PaperClipOutlined />
					Click or drag file to upload
				</Flex>
			</Upload.Dragger>
		</div>
	);
}
