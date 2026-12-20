import { DeleteOutlined, PictureOutlined } from '@ant-design/icons';
import { App, Button, ColorPicker, Flex, Form, Input, InputNumber, Modal, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { adminGet, adminPut } from './api';
import { getAdminConfig } from './config';
import { Preloader } from '../shared/components/Preloader';

interface EmailDesign {
	email_background_color: string;
	email_logo_attachment_id: number;
	email_logo_url: string;
	email_header_title: string;
	email_border_radius: number;
	email_footer_text: string;
	email_footer_color: string;
}
type MediaFrame = { on: (event: string, callback: () => void) => void; open: () => void; state: () => { get: (key: string) => { first: () => { toJSON: () => { id: number; url: string; type: string } } } } };
type MediaWindow = Window & typeof globalThis & { wp?: { media: (options: Record<string, unknown>) => MediaFrame } };

const pick = (settings: EmailDesign): EmailDesign => ({
	email_background_color: settings.email_background_color,
	email_logo_attachment_id: settings.email_logo_attachment_id,
	email_logo_url: settings.email_logo_url,
	email_header_title: settings.email_header_title,
	email_border_radius: settings.email_border_radius,
	email_footer_text: settings.email_footer_text,
	email_footer_color: settings.email_footer_color,
});

/** Colours, header logo, corner radius and footer text that wrap every notification email. */
export function EmailDesignModal({ open, onClose }: { open: boolean; onClose: () => void }) {
	const { message } = App.useApp();
	const [saved, setSaved] = useState<EmailDesign | null>(null);
	const [draft, setDraft] = useState<EmailDesign | null>(null);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		if (!open) return;
		setDraft(null);
		adminGet<EmailDesign>('settings/general')
			.then(response => {
				setSaved(pick(response.data));
				setDraft(pick(response.data));
			})
			.catch((reason: unknown) => {
				void message.error(reason instanceof Error ? reason.message : 'Email design could not be loaded.');
				onClose();
			});
	}, [open, message, onClose]);

	const change = (changes: Partial<EmailDesign>) => setDraft(current => (current ? { ...current, ...changes } : current));
	const dirty = draft !== null && saved !== null && JSON.stringify(draft) !== JSON.stringify(saved);

	const chooseLogo = () => {
		const media = (window as MediaWindow).wp?.media;
		if (!media) { void message.error('The WordPress media library is unavailable.'); return; }
		const frame = media({ title: 'Choose email logo', button: { text: 'Use this logo' }, library: { type: 'image' }, multiple: false });
		frame.on('select', () => {
			const attachment = frame.state().get('selection').first().toJSON();
			if (attachment.type !== 'image') { void message.error('Please select an image.'); return; }
			change({ email_logo_attachment_id: attachment.id, email_logo_url: attachment.url });
		});
		frame.open();
	};

	const save = async () => {
		if (!draft) return;
		setSaving(true);
		try {
			const response = await adminPut<EmailDesign>('settings/general', draft);
			setSaved(pick(response.data));
			void message.success('Email design saved.');
			onClose();
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Email design could not be saved.');
		} finally {
			setSaving(false);
		}
	};

	const siteName = getAdminConfig().siteName || 'Your site';

	return (
		<Modal
			open={open}
			title="Email Design"
			width={900}
			okText="Save"
			onOk={() => void save()}
			onCancel={onClose}
			okButtonProps={{ disabled: !dirty, loading: saving }}
			destroyOnHidden
		>
			{!draft ? <Preloader compact label="Loading email design…" /> : (
				<Flex className="sbay-email-design" gap={24} wrap>
					<Form layout="vertical" className="sbay-email-design__form">
						<Form.Item label="Header Logo">
							<Flex gap={8} align="center" wrap>
								<Button icon={<PictureOutlined />} onClick={chooseLogo}>{draft.email_logo_url ? 'Change logo' : 'Choose logo'}</Button>
								{draft.email_logo_url ? <Button icon={<DeleteOutlined />} onClick={() => change({ email_logo_attachment_id: 0, email_logo_url: '' })} aria-label="Remove logo" /> : null}
							</Flex>
							{draft.email_logo_url ? <div className="sbay-email-design__logo"><img src={draft.email_logo_url} alt="Email logo preview" /></div> : null}
							<Typography.Text type="secondary">Recommended: PNG or JPG, about 480 × 112 px (shown at 240 × 56 px so it stays sharp on high-density screens). Without a logo the site name is shown.</Typography.Text>
						</Form.Item>
						<Form.Item label="Header Title">
							<Input maxLength={120} value={draft.email_header_title} placeholder={siteName} onChange={event => change({ email_header_title: event.target.value })} />
							<Typography.Text type="secondary">Shown under the logo, or on its own when there is no logo.</Typography.Text>
						</Form.Item>
						<Form.Item label="Background Color">
							<ColorPicker showText disabledAlpha value={draft.email_background_color} onChange={color => change({ email_background_color: color.toHexString() })} />
						</Form.Item>
						<Form.Item label="Border Radius">
							<InputNumber min={0} max={32} value={draft.email_border_radius} suffix="px" onChange={value => change({ email_border_radius: Number(value ?? 0) })} />
						</Form.Item>
						<Form.Item label="Footer Text">
							<Input.TextArea rows={3} maxLength={500} value={draft.email_footer_text} onChange={event => change({ email_footer_text: event.target.value })} />
						</Form.Item>
						<Form.Item label="Footer Text Color">
							<ColorPicker showText disabledAlpha value={draft.email_footer_color} onChange={color => change({ email_footer_color: color.toHexString() })} />
						</Form.Item>
					</Form>
					<div className="sbay-email-design__preview" style={{ background: draft.email_background_color }} aria-label="Email preview">
						<div className="sbay-email-design__card" style={{ borderRadius: draft.email_border_radius }}>
							<div className="sbay-email-design__head">
								{draft.email_logo_url ? <img src={draft.email_logo_url} alt="" /> : null}
								{draft.email_header_title || !draft.email_logo_url ? <div className={`sbay-email-design__title${draft.email_logo_url ? ' is-below' : ''}`}>{draft.email_header_title || siteName}</div> : null}
							</div>
							<div className="sbay-email-design__body">
								<p>Hello Alex,</p>
								<p>A new reply was added to ticket <strong>#TKT-000123</strong>.</p>
								<p><a href="#preview" onClick={event => event.preventDefault()}>View ticket</a></p>
							</div>
						</div>
						{draft.email_footer_text ? <div className="sbay-email-design__foot" style={{ color: draft.email_footer_color }}>{draft.email_footer_text}</div> : null}
					</div>
				</Flex>
			)}
		</Modal>
	);
}
