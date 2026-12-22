import { DeleteOutlined } from "@ant-design/icons";
import { App, Avatar, Button, Card, Col, Descriptions, Empty, Flex, Popconfirm, Row, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { portalApi } from "../../api/portal";
import type { PortalVerification } from "../../api/types";
import { Preloader } from "../../../shared/components/Preloader";
import { formatDate } from "../../core/date";

const capitalize = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

export function PurchasesPage() {
	const { message } = App.useApp();
	const [purchases, setPurchases] = useState<PortalVerification[] | null>(null);
	const [removing, setRemoving] = useState<number | null>(null);

	const remove = async (id: number) => {
		setRemoving(id);
		try {
			await portalApi.deleteVerification(id);
			setPurchases(current => (current ? current.filter(item => item.id !== id) : current));
			message.success("Purchase removed.");
		} catch (error) {
			message.error(error instanceof Error ? error.message : "Purchase could not be removed.");
		} finally {
			setRemoving(null);
		}
	};

	useEffect(() => {
		portalApi.verifications().then(setPurchases);
	}, []);

	return (
		<Flex vertical gap={16}>
			<Flex justify="space-between" align="center" wrap gap={8}>
				<div>
					<Typography.Title level={3} style={{ margin: 0 }}>
						Verified purchases
					</Typography.Title>
					<Typography.Text type="secondary">Your connected products, licenses, and support coverage.</Typography.Text>
				</div>
				<Tag>{purchases?.length ?? 0} connected</Tag>
			</Flex>

			{!purchases ? (
				<Preloader compact label="Loading verified purchases…" />
			) : purchases.length === 0 ? (
				<Card>
					<Empty description="No verified purchases are connected yet." />
				</Card>
			) : (
				<Row gutter={[16, 16]}>
					{purchases.map(purchase => (
						<Col xs={24} md={12} xl={8} key={purchase.id}>
							<Card
								title={
									<Flex align="center" gap={10}>
										<Avatar>{(purchase.product_name ?? "P").charAt(0)}</Avatar>
										<span>{purchase.product_name ?? "Verified product"}</span>
									</Flex>
								}
								extra={
									<Flex align="center" gap={8}>
										{purchase.support_expired || purchase.status === "expired" ? (
											<Tag color="red" style={{ margin: 0 }}>expired</Tag>
										) : (
											<Tag color={purchase.status === "verified" ? "green" : "default"} style={{ margin: 0 }}>{purchase.status}</Tag>
										)}
										<Popconfirm
											title="Remove purchase"
											description="Remove this purchase from your account? Tickets that used it stay, without the purchase link."
											okText="Remove"
											okButtonProps={{ danger: true }}
											onConfirm={() => remove(purchase.id)}
										>
											<Button size="small" danger icon={<DeleteOutlined />} aria-label="Remove purchase" loading={removing === purchase.id} />
										</Popconfirm>
									</Flex>
								}
							>
								<Descriptions
									column={1}
									size="small"
									items={[
										{ key: "provider", label: "Provider", children: capitalize(purchase.provider) },
										{ key: "license", label: "License", children: purchase.license_type ?? "Unavailable" },
										{ key: "purchased", label: "Purchased", children: formatDate(purchase.purchased_at) },
										{ key: "support", label: "Support until", children: formatDate(purchase.support_expires_at) },
									]}
								/>
							</Card>
						</Col>
					))}
				</Row>
			)}
		</Flex>
	);
}
