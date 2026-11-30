// Store transition times with the status write so the timeline reflects
// changes made by the kitchen, rider, or admin helper.
export const orderStatusUpdate = (status) => ({
    status,
    [`statusTimes.${status}`]: new Date()
});
