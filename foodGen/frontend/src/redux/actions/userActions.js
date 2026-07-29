//Dispatch => Call API =>Update state based on success or failure

import api from "../../utils/api";
import {
  loginRequest,
  loginSuccess,
  loginFail,
  loadUserFail,
  logoutSuccess,
  logoutFail,
  updateRequest,
  updateSuccess,
  updateFail,
  updateReset,
  clearErrors,
} from "../slices/userSlice";

// LOGIN
// LOGIN
export const login = (email, password) => async (dispatch) => {
  try {
    dispatch(loginRequest());
    
    // Updated endpoint path to align with /v1/users pattern
    const { data } = await api.post("/v1/users/login", {
      email,
      password,
    });
    
    // Safely extract user whether it's wrapped in data.data.user or just data.user
    const userData = data?.data?.user || data?.user || data;
    
    dispatch(loginSuccess(userData));
  } catch (error) {
    console.error("Login error:", error.response?.data || error.message || error);
    dispatch(loginFail(error.response?.data?.message || error.message || "Login Failed"));
  }
};

//Register
export const register = (formData) => async (dispatch) => {
  try {
    dispatch(loginRequest());

    const { data } = await api.post("/v1/users/signup", formData, {
      headers: { "Content-Type": "application/json" },
    });
    
    const user = data?.data?.user || data?.user || data;
    dispatch(loginSuccess(user));
  } catch (error) {
    dispatch(loginFail(error.response?.data?.message || error.message || "Registration Failed"));
  }
};

//load user
export const loadUser = () => async (dispatch) => {
  try {
    dispatch(loginRequest());

    const { data } = await api.get("/v1/users/me");

    console.log("loadUser response:", data);

    const userData = data?.data?.user || data?.user || data;
    dispatch(loginSuccess(userData));
  } catch (error) {
    console.log("loadUser error:", error.response);
    dispatch(loadUserFail(error.response?.data?.message || error.message || "Failed to load user"));
  }
};

//update profile
export const updateProfile = (userData) => async (dispatch) => {
  try {
    dispatch(updateRequest());

    const { data } = await api.put("/v1/users/me/update", userData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    dispatch(updateSuccess(data.success));
  } catch (error) {
    dispatch(updateFail(error.response?.data?.message || error.message || "Update Failed"));
  }
};

//logout
export const logout = () => async (dispatch) => {
  try {
    await api.get("v1/users/logout");
    dispatch(logoutSuccess());
  } catch (error) {
    dispatch(logoutFail(error.response?.data?.message || error.message || "Logout Failed"));
  }
};
