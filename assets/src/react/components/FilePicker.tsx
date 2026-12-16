import { PaperClipOutlined } from "@ant-design/icons";
import { Flex, message, Upload } from "antd";
import type { UploadFile } from "antd";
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

const uidOf = (file: File) => `${file.name}-${file.lastModified}-${file.size}`;

/** Drag-and-drop attachment box shared by every ticket form. */
export function FilePicker({ files, onChange, disabled, maxSizeMb = 20, allowedExtensions = defaultExtensions, uploadedCount }: FilePickerProps) {
	const [messageApi, holder] = message.useMessage();
	const accept = allowedExtensions.map(extension => `.${extension}`).join(",");
	const fileList: UploadFile[] = files.map((file, index) => ({
		uid: uidOf(file),
		name: file.name,
		...(uploadedCount !== undefined && index >= uploadedCount
			? { status: "uploading" as const, percent: 60 }
			: { status: "done" as const }),
	}));

	return (
		<div className="sbay-file-picker">
			{holder}
			<Upload.Dragger
				multiple
				maxCount={MAX_FILES}
				accept={accept}
				disabled={disabled}
				fileList={fileList}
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
					if (files.length >= MAX_FILES) {
						messageApi.error(`You can attach up to ${MAX_FILES} files.`);
						return Upload.LIST_IGNORE;
					}
					if (!files.some(existing => uidOf(existing) === uidOf(file))) onChange([...files, file]);
					return false;
				}}
				onRemove={item => onChange(files.filter(file => uidOf(file) !== item.uid))}
			>
				<Flex gap={4} justify="center" align="center">
					<PaperClipOutlined />
					Click or drag file to upload
				</Flex>
			</Upload.Dragger>
		</div>
	);
}
