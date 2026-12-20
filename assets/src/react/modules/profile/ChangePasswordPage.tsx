import { Alert, Button, Flex, Form, Input } from "antd";
import { useEffect, useState } from "react";
import { PortalPageLoading } from "../../components/PortalPageLoading";
import { RequestState } from "../../../shared/components/RequestState";
import { portalApi } from "../../api/portal";
import type { ChangePasswordInput, PortalAccount } from "../../api/types";
import { AccountLayout } from "../../components/AccountLayout";
import { accountLinks } from "../../core/accountLinks";
import { Preloader } from '../../../shared/components/Preloader';

export function ChangePasswordPage() {
	const [account, setAccount] = useState<PortalAccount | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState(false);
	const [form] = Form.useForm<ChangePasswordInput>();

	useEffect(() => {
		portalApi
			.account()
			.then(setAccount)
			.catch((reason: unknown) =>
				setLoadError(reason instanceof Error ? reason.message : "Your account could not be loaded.")
			);
	}, []);

	const submit = async (values: ChangePasswordInput) => {
		setSaving(true);
		setError(null);
		try {
			await portalApi.changePassword(values);
			setDone(true);
			form.resetFields();
			// The session token changes with the password, so reload for a fresh security nonce.
			window.setTimeout(() => window.location.assign(accountLinks().tickets), 1500);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "Password could not be changed.");
		} finally {
			setSaving(false);
		}
	};

	if (!account && loadError) return <RequestState title="Account unavailable" message={loadError} />;
	if (!account) return <PortalPageLoading message="Loading your account…" />;

	return (
		<AccountLayout
			active="password"
			title="Change Password"
			person={{ name: account.display_name, email: account.email, avatarUrl: account.avatar_url }}
		>
			{saving ? <Preloader label="Saving…" /> : null}
			<Form form={form} layout="vertical" requiredMark onFinish={submit} style={{ marginTop: 24 }}>
				<Form.Item name="current_password" label="Current Password" rules={[{ required: true, message: "Enter your current password." }]}>
					<Input.Password autoComplete="current-password" />
				</Form.Item>
				<Form.Item
					name="new_password"
					label="New Password"
					rules={[
						{ required: true, message: "Enter a new password." },
						{ min: 8, message: "Use at least 8 characters." },
					]}
				>
					<Input.Password autoComplete="new-password" />
				</Form.Item>
				<Form.Item
					name="confirm_password"
					label="Confirm New Password"
					dependencies={["new_password"]}
					rules={[
						{ required: true, message: "Confirm your new password." },
						({ getFieldValue }) => ({
							validator: (_, value) =>
								!value || getFieldValue("new_password") === value
									? Promise.resolve()
									: Promise.reject(new Error("The new passwords do not match.")),
						}),
					]}
				>
					<Input.Password autoComplete="new-password" />
				</Form.Item>
				{error ? <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} /> : null}
				{done ? <Alert type="success" showIcon title="Password changed. Redirecting…" style={{ marginBottom: 16 }} /> : null}
				<Flex justify="flex-end">
					<Button type="primary" htmlType="submit" loading={saving} disabled={done}>
						Update
					</Button>
				</Flex>
			</Form>
		</AccountLayout>
	);
}
