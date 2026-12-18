export function buildFinancialAggregates({ trips = [], expenses = [], vehicles = [] }) {
  const activeTrips = trips.filter((trip) => trip.status !== 'cancelled');
  const completedTrips = trips.filter((trip) => trip.status === 'completed');
  const totalRevenue = completedTrips.reduce((sum, trip) => sum + (Number(trip.revenue) || 0), 0);
  const collectedRevenue = completedTrips
    .filter((trip) => trip.payment_status === 'paid')
    .reduce((sum, trip) => sum + (Number(trip.revenue) || 0), 0);
  const unpaidRevenue = completedTrips
    .filter((trip) => trip.payment_status === 'unpaid')
    .reduce((sum, trip) => sum + (Number(trip.revenue) || 0), 0);
  const totalExpense = expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
  const unallocatedExpense = expenses
    .filter((expense) => expense.vehicle_id == null)
    .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);

  const vehiclePerformance = vehicles.map((vehicle) => {
    const vehicleTrips = completedTrips.filter((trip) => trip.vehicle_id === vehicle.id);
    const vehicleExpenses = expenses.filter((expense) => expense.vehicle_id === vehicle.id);
    const revenue = vehicleTrips.reduce((sum, trip) => sum + (Number(trip.revenue) || 0), 0);
    const fuelExpense = vehicleExpenses
      .filter((expense) => expense.category === 'fuel')
      .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const maintenanceExpense = vehicleExpenses
      .filter((expense) => expense.category === 'maintenance')
      .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const otherExpense = vehicleExpenses
      .filter((expense) => expense.category !== 'fuel' && expense.category !== 'maintenance')
      .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const vehicleExpense = fuelExpense + maintenanceExpense + otherExpense;

    return {
      id: vehicle.id,
      plate_number: vehicle.plate_number,
      name: vehicle.name,
      capacity_label: vehicle.capacity_label,
      trip_count: vehicleTrips.length,
      revenue,
      fuel_expense: fuelExpense,
      maintenance_expense: maintenanceExpense,
      other_expense: otherExpense,
      total_expense: vehicleExpense,
      net_profit: revenue - vehicleExpense,
    };
  });

  return {
    summary: {
      totalRevenue,
      collectedRevenue,
      unpaidRevenue,
      totalExpense,
      unallocatedExpense,
      netProfit: totalRevenue - totalExpense,
      tripCount: activeTrips.length,
      completedCount: completedTrips.length,
      expenseCount: expenses.length,
    },
    vehiclePerformance,
  };
}

export function keepHighestOdo(recordedOdo, proposedOdo) {
  return Math.max(Number(recordedOdo) || 0, Number(proposedOdo) || 0);
}
