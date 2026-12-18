import { Button, Flex, Space, Typography } from 'antd';
import type { ReactNode } from 'react';
import './settings.scss';
import { Preloader } from '../shared/components/Preloader';

interface Props {
	title: string;
	description?: ReactNode;
	children: ReactNode;
	dirty: boolean;
	saving: boolean;
	canSave?: boolean;
	onSave: () => void;
	onDiscard: () => void;
}

/** Shared frame for the form-style settings screens: title, content and Save / Discard buttons. */
export function SettingsPanel({ title, description, children, dirty, saving, canSave = true, onSave, onDiscard }: Props) {
	return (
		<section className="sbay-panel">
			{saving ? <Preloader label="Saving…" /> : null}
			<header className="sbay-panel__head">
				<Typography.Title level={4} style={{ margin: 0 }}>{title}</Typography.Title>
				{description ? <Typography.Text type="secondary">{description}</Typography.Text> : null}
			</header>
			<div className="sbay-panel__body">{children}</div>
			<Flex className="sbay-panel__foot" justify="flex-start">
				<Space>
					<Button type="primary" loading={saving} disabled={!dirty || !canSave} onClick={onSave}>Save Changes</Button>
					<Button disabled={saving || !dirty} onClick={onDiscard}>Discard</Button>
				</Space>
			</Flex>
		</section>
	);
}
