import { Avatar, Card, Col, Descriptions, Empty, Flex, Row, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { portalApi } from "../../api/portal";
import type { PortalVerification } from "../../api/types";
import { Preloader } from "../../../shared/components/Preloader";
import { formatDate } from "../../core/date";

export function PurchasesPage() {
	const [purchases, setPurchases] = useState<PortalVerification[] | null>(null);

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
								extra={<Tag color={purchase.status === "verified" ? "green" : "default"}>{purchase.status}</Tag>}
							>
								<Descriptions
									column={1}
									size="small"
									items={[
										{ key: "provider", label: "Provider", children: purchase.provider },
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
