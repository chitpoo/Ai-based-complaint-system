package com.grievance.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** resolved = true closes the grievance; false needs a reason and sends it back. Rating is optional, 1-5. */
public record ConfirmRequest(@NotNull Boolean resolved, @Size(max = 500) String reason,
                             @Min(1) @Max(5) Integer rating) {
}
