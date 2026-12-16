import { ClockCircleOutlined, PaperClipOutlined } from "@ant-design/icons";
import { Avatar, Button, Divider, Flex, Image, Modal, Tag, Tooltip, Typography } from "antd";
import { fullDate, relativeDate } from "./ticketUi";

const { Text } = Typography;

export type MessageRole = "starter" | "agent" | "customer" | "note";

const roleStyles: Record<MessageRole, { border: string; color: string; label: string }> = {
	starter: { border: "#ffbd8b", color: "orange", label: "Starter" },
	agent: { border: "#84adff", color: "geekblue", label: "Agent" },
	customer: { border: "#95de64", color: "green", label: "Customer" },
	note: { border: "#ffd666", color: "gold", label: "Note by Agent" },
};

export interface MessageAttachment {
	id: number;
	name: string;
	sizeKb: number;
	loading?: boolean;
	actionLabel?: string;
	open: () => void;
}

interface Props {
	role: MessageRole;
	name: string;
	avatarUrl?: string | null;
	/** Raw created_at timestamp from the API. */
	time: string;
	html: string;
	attachments?: MessageAttachment[];
}

export function ConversationMessageBlock({ role, name, avatarUrl, time, html, attachments = [] }: Props) {
	const style = roleStyles[role];
	return (
		<div className={`sbay-message${role === "note" ? " is-note" : ""}`} style={{ borderLeft: `3px solid ${style.border}` }}>
			<Tag color={style.color} variant="filled">
				{style.label}
			</Tag>
			<Flex align="center" gap={10} className="sbay-message-author">
				<Avatar size={32} src={avatarUrl || undefined}>
					{name.charAt(0)}
				</Avatar>
				<Flex vertical>
					<Text strong>{name}</Text>
					<Tooltip title={fullDate(time)}>
						<Text type="secondary">
							<ClockCircleOutlined /> {relativeDate(time)}
						</Text>
					</Tooltip>
				</Flex>
			</Flex>
			<div className="sbay-rich-content sbay-message-body" dangerouslySetInnerHTML={{ __html: html }} />
			{attachments.length ? (
				<div className="sbay-message-attachments">
					<Divider dashed titlePlacement="start" orientationMargin={0} style={{ margin: "12px 0" }}>
						<Text style={{ fontWeight: 400 }}>Attachments ({attachments.length})</Text>
					</Divider>
					<Flex vertical align="flex-start" gap={4}>
						{attachments.map(file => (
							<Button
								key={file.id}
								type="link"
								className="sbay-attachment-link"
								icon={<PaperClipOutlined />}
								loading={file.loading}
								onClick={file.open}
								title={`${file.actionLabel ? `${file.actionLabel}: ` : ""}${file.name} (${Math.max(1, Math.ceil(file.sizeKb))} KB)`}
							>
								{file.name}
							</Button>
						))}
					</Flex>
				</div>
			) : null}
		</div>
	);
}

export interface AttachmentPreviewState {
	url: string;
	name: string;
	mime: string;
}

export function AttachmentPreviewModal({ preview, close }: { preview: AttachmentPreviewState | null; close: () => void }) {
	const dismiss = () => {
		if (preview) URL.revokeObjectURL(preview.url);
		close();
	};

	if (preview && preview.mime !== "application/pdf") {
		return (
			<Image.PreviewGroup
				items={[preview.url]}
				preview={{
					open: true,
					onOpenChange: open => {
						if (!open) dismiss();
					},
				}}
			/>
		);
	}

	return (
		<Modal open={Boolean(preview)} title={preview?.name} footer={null} width={880} destroyOnHidden onCancel={dismiss}>
			{preview ? <iframe src={preview.url} title={preview.name} style={{ width: "100%", height: "70vh", border: 0 }} /> : null}
		</Modal>
	);
}
