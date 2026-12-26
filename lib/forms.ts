// id of the application <form>, so a submit button elsewhere on the page can belong to it
// (<button type="submit" form={APPLICATION_FORM_ID}>). Kept outside the "use client" form file
// so server components can import it as a plain value.
export const APPLICATION_FORM_ID = "application-form";
