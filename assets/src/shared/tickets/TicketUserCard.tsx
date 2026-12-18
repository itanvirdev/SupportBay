import { CheckOutlined, CopyOutlined, MoreOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { App, Avatar, Button, Card, Dropdown, Empty, Flex, Form, Input, Modal, Space, Spin, Typography } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TicketContext } from "./TicketConversation";

const { Text } = Typography;

export interface TicketUserItem {
	id: number;
	name: string;
	email: string;
	first_name?: string;
	last_name?: string;
	avatar_url?: string;
}

export interface TicketUserActions {
	search: (term: string) => Promise<TicketUserItem[]>;
	create: (values: { first_name: string; last_name: string; email: string }) => Promise<TicketUserItem>;
	update: (id: number, values: { first_name: string; last_name: string }) => Promise<void>;
	change: (customerId: number) => Promise<void>;
}

interface Props {
	context: TicketContext;
	openCustomer?: (id: number) => void;
	actions?: TicketUserActions;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

export function TicketUserCard({ context, openCustomer, actions }: Props) {
	const { message } = App.useApp();
	const customer = context.customer;
	const canManage = Boolean(actions && context.permissions.user);
	const [editOpen, setEditOpen] = useState(false);
	const [changeOpen, setChangeOpen] = useState(false);
	const [copied, setCopied] = useState(false);

	const copyEmail = async () => {
		if (!customer?.email) return;
		try {
			await navigator.clipboard.writeText(customer.email);
			setCopied(true);
			window.setTimeout(() => setCopied(false), 1500);
		} catch {
			message.error("Could not copy the email address.");
		}
	};

	const menu = {
		items: [
			{ key: "edit", label: "Edit User", disabled: !customer },
			{ key: "change", label: "Change User" },
		],
		onClick: ({ key }: { key: string }) => (key === "edit" ? setEditOpen(true) : setChangeOpen(true)),
	};

	return (
		<>
			<Card
				size="small"
				title="Ticket User"
				extra={canManage ? (
					<Dropdown menu={menu} trigger={["click"]} placement="bottomRight" overlayClassName="sbay-user-menu">
						<Button size="small" icon={<MoreOutlined />} aria-label="Ticket user actions" className="sbay-user-more" />
					</Dropdown>
				) : null}
			>
				{customer ? (
					<Flex vertical align="center" gap={6} className="sbay-ticket-user">
						<Avatar size={96} src={customer.avatar_url || undefined}>{customer.name.charAt(0)}</Avatar>
						<Text strong style={{ fontSize: 16 }}>{customer.name}</Text>
						{customer.email ? (
							<Flex align="center" gap={6} style={{ maxWidth: "100%" }}>
								<Text type="secondary" ellipsis>{customer.email}</Text>
								<Button
									type="text"
									size="small"
									aria-label="Copy email"
									onClick={copyEmail}
									icon={copied ? <CheckOutlined /> : <CopyOutlined />}
									style={{ color: "var(--sbay-link, #1677ff)" }}
								/>
							</Flex>
						) : null}
						{openCustomer ? (
							<Button type="link" size="small" onClick={() => openCustomer(customer.id)}>View customer profile</Button>
						) : null}
					</Flex>
				) : (
					<Text type="secondary">No linked customer</Text>
				)}
			</Card>
			{customer && actions ? (
				<EditUserModal open={editOpen} onClose={() => setEditOpen(false)} customer={customer} actions={actions} />
			) : null}
			{actions ? <ChangeUserModal open={changeOpen} onClose={() => setChangeOpen(false)} currentId={customer?.id} actions={actions} /> : null}
		</>
	);
}

function EditUserModal({ open, onClose, customer, actions }: { open: boolean; onClose: () => void; customer: NonNullable<TicketContext["customer"]>; actions: TicketUserActions }) {
	const { message } = App.useApp();
	const [form] = Form.useForm();
	const [saving, setSaving] = useState(false);
	const [dirty, setDirty] = useState(false);

	const parts = customer.name.split(" ");
	const initial = {
		first_name: customer.first_name ?? parts[0] ?? "",
		last_name: customer.last_name ?? parts.slice(1).join(" "),
		email: customer.email ?? "",
	};

	useEffect(() => {
		if (open) {
			form.setFieldsValue(initial);
			setDirty(false);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, customer.id]);

	const submit = async () => {
		const values = await form.validateFields();
		setSaving(true);
		try {
			await actions.update(customer.id, { first_name: values.first_name.trim(), last_name: values.last_name.trim() });
			message.success("User updated.");
			onClose();
		} catch (error) {
			message.error(errorText(error));
		} finally {
			setSaving(false);
		}
	};

	return (
		<Modal
			title="Edit Ticket User"
			open={open}
			onCancel={onClose}
			destroyOnHidden
			footer={[
				<Button key="cancel" onClick={onClose}>Cancel</Button>,
				<Button key="save" type="primary" loading={saving} disabled={!dirty} onClick={submit}>Update</Button>,
			]}
		>
			<Form
				form={form}
				layout="vertical"
				initialValues={initial}
				onValuesChange={() => {
					const current = form.getFieldsValue();
					setDirty(current.first_name !== initial.first_name || current.last_name !== initial.last_name);
				}}
			>
				<Form.Item name="first_name" label="First Name" rules={[{ required: true, whitespace: true, message: "First name is required." }]}>
					<Input />
				</Form.Item>
				<Form.Item name="last_name" label="Last Name" rules={[{ required: true, whitespace: true, message: "Last name is required." }]}>
					<Input />
				</Form.Item>
				<Form.Item name="email" label="Email Address">
					<Input disabled />
				</Form.Item>
			</Form>
		</Modal>
	);
}

function ChangeUserModal({ open, onClose, currentId, actions }: { open: boolean; onClose: () => void; currentId?: number; actions: TicketUserActions }) {
	const { message } = App.useApp();
	const [term, setTerm] = useState("");
	const [users, setUsers] = useState<TicketUserItem[]>([]);
	const [loading, setLoading] = useState(false);
	const [busyId, setBusyId] = useState<number | null>(null);
	const [creating, setCreating] = useState(false);
	const [createForm] = Form.useForm();
	const [createSaving, setCreateSaving] = useState(false);
	const requestId = useRef(0);

	const load = useCallback(async (search: string) => {
		const id = ++requestId.current;
		setLoading(true);
		try {
			const items = await actions.search(search);
			if (id === requestId.current) setUsers(items);
		} catch (error) {
			if (id === requestId.current) message.error(errorText(error));
		} finally {
			if (id === requestId.current) setLoading(false);
		}
	}, [actions, message]);

	useEffect(() => {
		if (open) {
			setTerm("");
			void load("");
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const choose = async (user: TicketUserItem) => {
		if (user.id === currentId) {
			onClose();
			return;
		}
		setBusyId(user.id);
		try {
			await actions.change(user.id);
			message.success("Ticket user changed.");
			onClose();
		} catch (error) {
			message.error(errorText(error));
		} finally {
			setBusyId(null);
		}
	};

	const createUser = async () => {
		const values = await createForm.validateFields();
		setCreateSaving(true);
		try {
			const user = await actions.create({ first_name: values.first_name.trim(), last_name: values.last_name.trim(), email: values.email.trim() });
			setCreating(false);
			createForm.resetFields();
			await choose(user);
		} catch (error) {
			message.error(errorText(error));
		} finally {
			setCreateSaving(false);
		}
	};

	return (
		<>
			<Modal title="Change Ticket User" open={open} onCancel={onClose} footer={null} width={700} destroyOnHidden>
				<Flex vertical gap={16}>
					<div>
						<Text strong>Search User</Text>
						<Space.Compact style={{ width: "100%", marginTop: 6 }}>
							<Input
								placeholder="Search by name or email"
								value={term}
								onChange={event => setTerm(event.target.value)}
								onPressEnter={() => void load(term)}
							/>
							<Button type="primary" icon={<SearchOutlined />} onClick={() => void load(term)} aria-label="Search" />
						</Space.Compact>
					</div>
					<div>
						<Flex justify="space-between" align="center" style={{ marginBottom: 6 }}>
							<Text strong>Select User</Text>
							<Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>Create User</Button>
						</Flex>
						<Spin spinning={loading}>
							<div className="sbay-user-list">
								{users.length === 0 && !loading ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No users found" /> : null}
								{users.map(user => (
									<button
										type="button"
										key={user.id}
										className={`sbay-user-list__item${user.id === currentId ? " is-current" : ""}`}
										disabled={busyId !== null}
										onClick={() => void choose(user)}
									>
										<Avatar src={user.avatar_url || undefined}>{user.name.charAt(0)}</Avatar>
										<span className="sbay-user-list__text">
											<Text strong>{user.name}</Text>
											<Text type="secondary">{user.email}</Text>
										</span>
										{busyId === user.id ? <Spin size="small" /> : null}
									</button>
								))}
							</div>
						</Spin>
					</div>
				</Flex>
			</Modal>
			<Modal
				title="Create User"
				open={creating}
				onCancel={() => setCreating(false)}
				destroyOnHidden
				footer={[
					<Button key="cancel" onClick={() => setCreating(false)}>Cancel</Button>,
					<Button key="create" type="primary" loading={createSaving} onClick={createUser}>Create</Button>,
				]}
			>
				<Form form={createForm} layout="vertical">
					<Form.Item name="first_name" label="First Name" rules={[{ required: true, whitespace: true, message: "First name is required." }]}><Input /></Form.Item>
					<Form.Item name="last_name" label="Last Name" rules={[{ required: true, whitespace: true, message: "Last name is required." }]}><Input /></Form.Item>
					<Form.Item name="email" label="Email Address" rules={[{ required: true, type: "email", message: "Enter a valid email address." }]}><Input /></Form.Item>
				</Form>
			</Modal>
		</>
	);
}
