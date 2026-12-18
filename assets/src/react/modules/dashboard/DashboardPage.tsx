import { Avatar, Button, Card, Col, Empty, Flex, List, Row, Statistic, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { portalApi } from "../../api/portal";
import type { PortalOverview, PortalTicket, PortalVerification } from "../../api/types";
import { getConfig } from "../../core/config";
import { formatDate } from "../../core/date";
import { Preloader } from "../../../shared/components/Preloader";

interface DashboardPageProps {
	overview: PortalOverview;
	navigate: (path: string) => void;
}

export function DashboardPage({ overview, navigate }: DashboardPageProps) {
	const config = getConfig();
	const [tickets, setTickets] = useState<PortalTicket[]>([]);
	const [verifications, setVerifications] = useState<PortalVerification[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		Promise.all([portalApi.tickets(), portalApi.verifications()])
			.then(([ticketData, verificationData]) => {
				setTickets(ticketData.data);
				setVerifications(verificationData);
			})
			.finally(() => setLoading(false));
	}, []);

	const name = overview.customer.company ?? "there";

	return (
		<Flex vertical gap={16}>
			{loading ? <Preloader label="Loading dashboard…" /> : null}
			<div>
				<Typography.Title level={3} style={{ margin: 0 }}>
					Welcome back, {name}.
				</Typography.Title>
				<Typography.Text type="secondary">Here&apos;s the latest across your products and support.</Typography.Text>
			</div>

			<Row gutter={[16, 16]}>
				<Col xs={24} md={8}>
					<Card>
						<Statistic title="Support tickets" value={overview.summary.tickets} />
					</Card>
				</Col>
				<Col xs={24} md={8}>
					<Card>
						<Statistic title="Verified purchases" value={overview.summary.verifications} />
					</Card>
				</Col>
				<Col xs={24} md={8}>
					<Card>
						<Statistic title="Account standing" value={overview.customer.state} styles={{ content: { textTransform: "capitalize" } }} />
					</Card>
				</Col>
			</Row>

			<Row gutter={[16, 16]}>
				<Col xs={24} lg={12}>
					<Card
						title="Your tickets"
						loading={loading}
						extra={
							<Button type="link" onClick={() => navigate("/support/tickets/")}>
								View all
							</Button>
						}
					>
						{tickets.length === 0 ? (
							<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No support conversations yet." />
						) : (
							<List
								dataSource={tickets.slice(0, 4)}
								renderItem={ticket => (
									<List.Item
										key={ticket.id}
										style={{ cursor: "pointer" }}
										onClick={() => navigate(`/support/tickets/${ticket.id}/`)}
										extra={<Tag>{ticket.priority}</Tag>}
									>
										<List.Item.Meta
											title={ticket.subject}
											description={
												<>
													<Tag color={ticket.status === "closed" ? "default" : "green"} variant="filled">
														{config.ticketStatusLabels[ticket.status] ?? ticket.status}
													</Tag>
													Updated {formatDate(ticket.updated_at)}
												</>
											}
										/>
									</List.Item>
								)}
							/>
						)}
					</Card>
				</Col>
				<Col xs={24} lg={12}>
					<Card
						title="Verified purchases"
						loading={loading}
						extra={
							<Button type="link" onClick={() => navigate("/support/purchases/")}>
								View all
							</Button>
						}
					>
						{verifications.length === 0 ? (
							<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No verified purchases connected." />
						) : (
							<List
								dataSource={verifications.slice(0, 3)}
								renderItem={verification => (
									<List.Item key={verification.id} extra={<Tag color="green">Verified</Tag>}>
										<List.Item.Meta
											avatar={<Avatar>{(verification.product_name ?? "P").charAt(0)}</Avatar>}
											title={verification.product_name ?? "Verified product"}
											description={`${verification.license_type ?? "Purchase verified"} · Support until ${formatDate(verification.support_expires_at)}`}
										/>
									</List.Item>
								)}
							/>
						)}
					</Card>
				</Col>
			</Row>
		</Flex>
	);
}
