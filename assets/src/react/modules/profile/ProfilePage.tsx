import { DeleteOutlined, UploadOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, Avatar, Button, Col, Divider, Flex, Form, Input, List, Row, Space, Tag, Typography, Upload } from "antd";
import { useCallback, useEffect, useState } from "react";
import { PortalPageLoading } from "../../components/PortalPageLoading";
import { RequestState } from "../../../shared/components/RequestState";
import { portalApi } from "../../api/portal";
import type { PortalAccount, PortalProfile, PortalProviderConnection, UpdateProfileInput } from "../../api/types";
import { AccountLayout } from "../../components/AccountLayout";
import { Preloader } from '../../../shared/components/Preloader';

interface ProfilePageProps {
	/** Called after the profile or image changes so the shell can refresh. */
	onUpdated?: (profile: PortalProfile) => void;
	showProviders?: boolean;
}

interface FormValues extends UpdateProfileInput {
	first_name: string;
	last_name: string;
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function ProfilePage({ onUpdated, showProviders = true }: ProfilePageProps) {
	const [account, setAccount] = useState<PortalAccount | null>(null);
	const [profile, setProfile] = useState<PortalProfile | null>(null);
	const [providers, setProviders] = useState<PortalProviderConnection[]>([]);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [imageBusy, setImageBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [form] = Form.useForm<FormValues>();

	const load = useCallback(async () => {
		setLoadError(null);
		try {
			const [accountData, profileData, connections] = await Promise.all([
				portalApi.account(),
				portalApi.profile(),
				showProviders ? portalApi.providerConnections() : Promise.resolve([]),
			]);
			setAccount(accountData);
			setProfile(profileData);
			setProviders(connections);
			form.setFieldsValue({
				first_name: accountData.first_name,
				last_name: accountData.last_name,
				company: profileData.company ?? "",
				phone: profileData.phone ?? "",
				country: profileData.country ?? "",
				timezone: profileData.timezone ?? "",
				language: profileData.language ?? "",
			});
		} catch (reason) {
			setLoadError(reason instanceof Error ? reason.message : "Your profile could not be loaded.");
		}
	}, [form, showProviders]);

	useEffect(() => {
		void load();
	}, [load]);

	const changeImage = async (task: () => Promise<PortalAccount>) => {
		setImageBusy(true);
		setError(null);
		setNotice(null);
		try {
			const updated = await task();
			setAccount(updated);
			setNotice("Profile image updated.");
			if (profile) onUpdated?.({ ...profile, avatar_url: updated.avatar_url });
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "The profile image could not be updated.");
		} finally {
			setImageBusy(false);
		}
	};

	const beforeUpload = (file: File) => {
		if (!file.type.startsWith("image/")) {
			setError("Please choose an image file (JPG, PNG, GIF or WebP).");
		} else if (file.size > MAX_AVATAR_BYTES) {
			setError("The image must be 2 MB or smaller.");
		} else {
			void changeImage(() => portalApi.uploadAvatar(file));
		}
		return false;
	};

	const submit = async ({ first_name, last_name, ...details }: FormValues) => {
		setSaving(true);
		setError(null);
		setNotice(null);
		try {
			const updatedAccount = await portalApi.updateName(first_name, last_name);
			const updatedProfile = await portalApi.updateProfile(details);
			setAccount(updatedAccount);
			setProfile(updatedProfile);
			onUpdated?.(updatedProfile);
			setNotice("Profile saved.");
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "Profile could not be updated.");
		} finally {
			setSaving(false);
		}
	};

	if (!account && loadError) return <RequestState title="Profile unavailable" message={loadError} retry={() => void load()} />;
	if (!account || !profile) return <PortalPageLoading message="Loading your profile…" />;

	return (
		<AccountLayout
			active="profile"
			title="Profile"
			person={{ name: account.display_name, email: account.email, avatarUrl: account.avatar_url }}
		>
			{saving || imageBusy ? <Preloader label="Saving…" /> : null}
			<Flex align="center" gap={16} wrap style={{ margin: "24px 0 8px" }}>
				<Avatar size={72} src={account.avatar_url || undefined} icon={<UserOutlined />} />
				<Space wrap>
					<Upload accept="image/*" showUploadList={false} beforeUpload={beforeUpload} disabled={imageBusy}>
						<Button icon={<UploadOutlined />} loading={imageBusy}>
							Upload image
						</Button>
					</Upload>
					{account.has_custom_avatar ? (
						<Button
							danger
							icon={<DeleteOutlined />}
							disabled={imageBusy}
							onClick={() => void changeImage(() => portalApi.removeAvatar())}
						>
							Remove
						</Button>
					) : null}
					<Typography.Text type="secondary">JPG, PNG, GIF or WebP up to 2 MB.</Typography.Text>
				</Space>
			</Flex>

			<Form form={form} layout="vertical" requiredMark onFinish={submit} style={{ marginTop: 16 }}>
				<Row gutter={16}>
					<Col xs={24} md={12}>
						<Form.Item name="first_name" label="First Name" rules={[{ required: true, message: "Enter your first name." }]}>
							<Input maxLength={100} />
						</Form.Item>
					</Col>
					<Col xs={24} md={12}>
						<Form.Item name="last_name" label="Last Name" rules={[{ required: true, message: "Enter your last name." }]}>
							<Input maxLength={100} />
						</Form.Item>
					</Col>
					<Col xs={24} md={12}>
						<Form.Item name="company" label="Company">
							<Input maxLength={150} />
						</Form.Item>
					</Col>
					<Col xs={24} md={12}>
						<Form.Item name="phone" label="Phone">
							<Input maxLength={50} inputMode="tel" />
						</Form.Item>
					</Col>
					<Col xs={24} md={12}>
						<Form.Item name="country" label="Country">
							<Input maxLength={100} />
						</Form.Item>
					</Col>
					<Col xs={24} md={12}>
						<Form.Item name="timezone" label="Timezone" extra="Example: Asia/Dhaka">
							<Input maxLength={100} />
						</Form.Item>
					</Col>
					<Col xs={24} md={12}>
						<Form.Item name="language" label="Language" extra="Example: en or en_US">
							<Input maxLength={20} />
						</Form.Item>
					</Col>
				</Row>
				{error ? <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} /> : null}
				{notice ? <Alert type="success" showIcon closable title={notice} onClose={() => setNotice(null)} style={{ marginBottom: 16 }} /> : null}
				<Flex justify="flex-end">
					<Button type="primary" htmlType="submit" loading={saving}>
						Update
					</Button>
				</Flex>
			</Form>

			{showProviders ? (
				<>
					<Divider />
					<Typography.Title level={5}>Connected providers</Typography.Title>
					<Typography.Paragraph type="secondary">
						Connect an account to verify new Purchase Codes/Keys securely.
					</Typography.Paragraph>
					{providers.length ? (
						<List
							dataSource={providers}
							renderItem={provider => (
								<List.Item
									key={provider.slug}
									actions={[
										<Button key="connect" href={provider.connect_url}>
											{provider.connected ? "Reconnect" : "Connect"}
										</Button>,
									]}
								>
									<List.Item.Meta
										title={provider.name}
										description={provider.connected ? `Connected as ${provider.reference}` : "Not connected"}
									/>
									<Tag color={provider.connected ? "green" : "default"}>
										{provider.connected ? "Connected" : "Not connected"}
									</Tag>
								</List.Item>
							)}
						/>
					) : (
						<Alert type="info" showIcon title="No OAuth providers are currently available." />
					)}
				</>
			) : null}
		</AccountLayout>
	);
}
